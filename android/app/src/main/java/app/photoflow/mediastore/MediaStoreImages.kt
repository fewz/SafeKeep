package app.photoflow.mediastore

import android.content.ContentResolver
import android.content.ContentUris
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.MediaStore
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject

/**
 * Reads photos and videos from MediaStore.Files in one query, so "newest first" holds across both
 * kinds and paging stays simple. Metadata only, never file bytes. A photo keeps its
 * MediaStore.Images URI and a video gets a MediaStore.Video URI; both share the same _ID space as
 * before, so rows stored by earlier versions keep their media_store_id and uri.
 */
object MediaStoreImages {
    data class Page(val photos: JSArray)

    private const val MEDIA_TYPE = MediaStore.Files.FileColumns.MEDIA_TYPE
    private const val TYPE_IMAGE = MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE
    private const val TYPE_VIDEO = MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO

    /** [images] and [videos] say which kinds may be read; a kind without permission is left out. */
    fun scan(
        context: Context,
        limit: Int,
        offset: Int,
        sinceMillis: Long?,
        images: Boolean = true,
        videos: Boolean = true,
    ): Page {
        if (!images && !videos) {
            return Page(JSArray())
        }
        val resolver = context.contentResolver
        val projection = projection()
        val clauses = mutableListOf(typeSelection(images, videos))
        val args = mutableListOf<String>()
        if (sinceMillis != null && sinceMillis > 0) {
            clauses.add("${MediaStore.MediaColumns.DATE_MODIFIED} > ?")
            args.add((sinceMillis / 1000L).toString())
        }
        val selection = clauses.joinToString(" AND ") { "($it)" }
        // Before Android 10 the taken date is often missing for videos, so order by modified date.
        val sortColumns = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            arrayOf(MediaStore.Video.Media.DATE_TAKEN, MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns._ID)
        } else {
            arrayOf(MediaStore.MediaColumns.DATE_MODIFIED, MediaStore.MediaColumns._ID)
        }
        val cursor = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val query = Bundle().apply {
                putStringArray(ContentResolver.QUERY_ARG_SORT_COLUMNS, sortColumns)
                putInt(
                    ContentResolver.QUERY_ARG_SORT_DIRECTION,
                    ContentResolver.QUERY_SORT_DIRECTION_DESCENDING,
                )
                putInt(ContentResolver.QUERY_ARG_LIMIT, limit)
                putInt(ContentResolver.QUERY_ARG_OFFSET, offset)
                putString(ContentResolver.QUERY_ARG_SQL_SELECTION, selection)
                putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, args.toTypedArray())
            }
            resolver.query(collection(), projection, query, null)
        } else {
            resolver.query(
                collection(),
                projection,
                selection,
                args.toTypedArray(),
                "${MediaStore.MediaColumns.DATE_MODIFIED} DESC, ${MediaStore.MediaColumns._ID} DESC LIMIT $limit OFFSET $offset",
            )
        } ?: return Page(JSArray())

        val photos = JSArray()
        cursor.use {
            val idColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
            val typeColumn = it.getColumnIndexOrThrow(MEDIA_TYPE)
            val nameColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns.DISPLAY_NAME)
            val mimeColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns.MIME_TYPE)
            val sizeColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns.SIZE)
            val widthColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns.WIDTH)
            val heightColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns.HEIGHT)
            val takenColumn = it.getColumnIndexOrThrow(MediaStore.Video.Media.DATE_TAKEN)
            val modifiedColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns.DATE_MODIFIED)
            val durationColumn = it.getColumnIndex(MediaStore.Video.Media.DURATION)
            val relativeColumn = it.getColumnIndex(MediaStore.MediaColumns.RELATIVE_PATH)
            while (it.moveToNext()) {
                val id = it.getLong(idColumn)
                val video = it.getInt(typeColumn) == TYPE_VIDEO
                val modifiedMillis = it.getLong(modifiedColumn) * 1000L
                val taken = if (it.isNull(takenColumn)) 0L else it.getLong(takenColumn)
                val item = JSObject()
                item.put("mediaStoreId", id.toString())
                item.put("uri", ContentUris.withAppendedId(kindUri(video), id).toString())
                item.put("fileName", it.getString(nameColumn) ?: if (video) "video.mp4" else "photo.jpg")
                item.put("mimeType", it.getString(mimeColumn) ?: if (video) "video/mp4" else "application/octet-stream")
                item.put("sizeBytes", if (it.isNull(sizeColumn)) 0 else it.getLong(sizeColumn))
                item.put("width", if (it.isNull(widthColumn)) 0 else it.getInt(widthColumn))
                item.put("height", if (it.isNull(heightColumn)) 0 else it.getInt(heightColumn))
                item.put("dateTaken", if (taken > 0) taken else modifiedMillis)
                item.put("dateModified", modifiedMillis)
                if (relativeColumn >= 0 && !it.isNull(relativeColumn)) {
                    item.put("relativePath", it.getString(relativeColumn))
                }
                if (video && durationColumn >= 0 && !it.isNull(durationColumn)) {
                    val duration = it.getLong(durationColumn)
                    if (duration > 0) {
                        item.put("durationMs", duration)
                    }
                }
                photos.put(item)
            }
        }
        return Page(photos)
    }

    /** Ids of every item of the readable kinds. A kind without permission is not listed at all. */
    fun listIds(context: Context, images: Boolean = true, videos: Boolean = true): JSArray {
        val ids = JSArray()
        if (!images && !videos) {
            return ids
        }
        val cursor = context.contentResolver.query(
            collection(),
            arrayOf(MediaStore.MediaColumns._ID),
            typeSelection(images, videos),
            null,
            null,
        ) ?: return ids
        cursor.use {
            val idColumn = it.getColumnIndexOrThrow(MediaStore.MediaColumns._ID)
            while (it.moveToNext()) {
                ids.put(it.getLong(idColumn).toString())
            }
        }
        return ids
    }

    private fun typeSelection(images: Boolean, videos: Boolean): String {
        return when {
            images && videos -> "$MEDIA_TYPE IN ($TYPE_IMAGE, $TYPE_VIDEO)"
            videos -> "$MEDIA_TYPE = $TYPE_VIDEO"
            else -> "$MEDIA_TYPE = $TYPE_IMAGE"
        }
    }

    private fun kindUri(video: Boolean): Uri {
        return if (video) MediaStore.Video.Media.EXTERNAL_CONTENT_URI else MediaStore.Images.Media.EXTERNAL_CONTENT_URI
    }

    private fun collection(): Uri = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL)
    } else {
        MediaStore.Files.getContentUri("external")
    }

    private fun projection(): Array<String> {
        val columns = mutableListOf(
            MediaStore.MediaColumns._ID,
            MEDIA_TYPE,
            MediaStore.MediaColumns.DISPLAY_NAME,
            MediaStore.MediaColumns.MIME_TYPE,
            MediaStore.MediaColumns.SIZE,
            MediaStore.MediaColumns.WIDTH,
            MediaStore.MediaColumns.HEIGHT,
            MediaStore.MediaColumns.DATE_MODIFIED,
            // The "datetaken" and "duration" columns exist in the files table on every supported version.
            MediaStore.Video.Media.DATE_TAKEN,
            MediaStore.Video.Media.DURATION,
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            columns.add(MediaStore.MediaColumns.RELATIVE_PATH)
        }
        return columns.toTypedArray()
    }
}
