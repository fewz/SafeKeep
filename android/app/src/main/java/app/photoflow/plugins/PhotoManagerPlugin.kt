package app.photoflow.plugins

import android.app.Activity
import android.app.RecoverableSecurityException
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.IntentSender
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Log
import app.photoflow.mediastore.PhotoAccess
import androidx.activity.result.ActivityResultLauncher
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject

@CapacitorPlugin(name = "PhotoManager")
class PhotoManagerPlugin : Plugin() {
    private var deleteLauncher: ActivityResultLauncher<IntentSenderRequest>? = null
    private var pendingCallId: String? = null
    private var pendingIds: List<String> = emptyList()
    private var pendingSingle = false
    private var pendingSettled: List<JSObject> = emptyList()

    override fun load() {
        deleteLauncher = bridge.registerForActivityResult(
            ActivityResultContracts.StartIntentSenderForResult(),
        ) { result ->
            val call = pendingCallId?.let { bridge.getSavedCall(it) } ?: return@registerForActivityResult
            val confirmed = result.resultCode == Activity.RESULT_OK
            val error = if (confirmed) null else "Deletion was not confirmed."
            val results = pendingSettled + pendingIds.map { resultItem(it, confirmed, error) }
            call.resolve(payload(results, pendingSingle))
            bridge.releaseCall(call)
            pendingCallId = null
            pendingSettled = emptyList()
        }
    }

    @PluginMethod
    fun deletePhoto(call: PluginCall) {
        val mediaStoreId = call.getString("mediaStoreId")
        val uri = call.getString("uri")
        if (mediaStoreId.isNullOrBlank() || uri.isNullOrBlank()) {
            call.reject("A photo id and URI are required.")
            return
        }
        deleteAll(call, listOf(PhotoRef(mediaStoreId, Uri.parse(uri))), true)
    }

    /**
     * Opens a video in the phone's video player app. The user asked for it (the Open button in the
     * viewer), the player gets read access to this one URI only.
     */
    @PluginMethod
    fun openInPlayer(call: PluginCall) {
        val uri = call.getString("uri")
        if (uri.isNullOrBlank()) {
            call.reject("A video URI is required.")
            return
        }
        val mimeType = call.getString("mimeType")?.takeIf { it.isNotBlank() } ?: "video/*"
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(Uri.parse(uri), mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        try {
            context.startActivity(intent)
            call.resolve()
        } catch (_: ActivityNotFoundException) {
            call.reject("No video player app was found.")
        } catch (_: SecurityException) {
            call.reject("This video can no longer be opened.")
        }
    }

    @PluginMethod
    fun deletePhotos(call: PluginCall) {
        val photos = call.getArray("photos")
        if (photos == null) {
            call.reject("No photos were provided.")
            return
        }
        val parsed = mutableListOf<PhotoRef>()
        for (index in 0 until photos.length()) {
            val item = photos.get(index)
            if (item !is JSONObject) {
                continue
            }
            val mediaStoreId = item.optString("mediaStoreId")
            val uri = item.optString("uri")
            if (mediaStoreId.isNotBlank() && uri.isNotBlank()) {
                parsed.add(PhotoRef(mediaStoreId, Uri.parse(uri)))
            }
        }
        if (parsed.isEmpty()) {
            call.reject("No photos were provided.")
            return
        }
        deleteAll(call, parsed, false)
    }

    private fun deleteAll(call: PluginCall, photos: List<PhotoRef>, single: Boolean) {
        try {
            deleteAllUnchecked(call, photos, single)
        } catch (error: RuntimeException) {
            // An exception thrown here would crash the app (Capacitor rethrows it on its plugin
            // thread). Report the photos as not deleted instead.
            Log.w(TAG, "Delete request failed for ${photos.size} item(s): ${error.javaClass.simpleName}")
            call.resolve(resultsPayload(photos.map { it.mediaStoreId }, false, "The photo could not be deleted. Try again.", single))
        }
    }

    private fun deleteAllUnchecked(call: PluginCall, photos: List<PhotoRef>, single: Boolean) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // createDeleteRequest rejects the whole batch ("Invalid Uri") when one item no longer
            // exists, e.g. it was deleted or moved to the trash in another app. Ask only for the
            // items that are still there.
            val results = mutableListOf<JSObject>()
            val present = mutableListOf<PhotoRef>()
            for (photo in photos) {
                when (presence(photo.uri)) {
                    Presence.PRESENT -> present.add(photo)
                    // Gone and we can see the whole library: it is already off the phone.
                    Presence.GONE -> if (hasFullAccess(photo.uri)) {
                        results.add(resultItem(photo.mediaStoreId, true, null))
                    } else {
                        results.add(resultItem(photo.mediaStoreId, false, "Safekeep can no longer see this item."))
                    }
                    Presence.UNKNOWN -> results.add(resultItem(photo.mediaStoreId, false, "Photo access was denied."))
                }
            }
            if (present.isEmpty()) {
                call.resolve(payload(results, single))
                return
            }
            val pending = MediaStore.createDeleteRequest(
                context.contentResolver,
                present.map { it.uri },
            )
            launchConfirmation(call, present.map { it.mediaStoreId }, pending.intentSender, single, results)
            return
        }

        val results = mutableListOf<JSObject>()
        for (photo in photos) {
            try {
                val deleted = context.contentResolver.delete(photo.uri, null, null) > 0
                results.add(resultItem(photo.mediaStoreId, deleted, if (deleted) null else "The file could not be deleted."))
            } catch (security: SecurityException) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && security is RecoverableSecurityException) {
                    launchConfirmation(
                        call,
                        listOf(photo.mediaStoreId),
                        security.userAction.actionIntent.intentSender,
                        single,
                    )
                    return
                }
                results.add(resultItem(photo.mediaStoreId, false, "Photo access was denied."))
            }
        }
        call.resolve(payload(results, single))
    }

    private fun launchConfirmation(
        call: PluginCall,
        ids: List<String>,
        intentSender: IntentSender,
        single: Boolean,
        settled: List<JSObject> = emptyList(),
    ) {
        val launcher = deleteLauncher
        if (launcher == null) {
            call.reject("This Android version could not ask to delete the file.")
            return
        }
        pendingIds = ids
        pendingSingle = single
        pendingSettled = settled
        pendingCallId = call.callbackId
        bridge.saveCall(call)
        launcher.launch(IntentSenderRequest.Builder(intentSender).build())
    }

    private fun resultsPayload(ids: List<String>, success: Boolean, error: String?, single: Boolean): JSObject {
        return payload(ids.map { resultItem(it, success, error) }, single)
    }

    private fun payload(results: List<JSObject>, single: Boolean): JSObject {
        if (single) {
            return results.first()
        }
        val array = JSArray()
        results.forEach { array.put(it) }
        return JSObject().put("results", array)
    }

    private fun resultItem(mediaStoreId: String, success: Boolean, error: String?): JSObject {
        val item = JSObject()
        item.put("mediaStoreId", mediaStoreId)
        item.put("success", success)
        if (error != null) {
            item.put("error", error)
        }
        return item
    }

    /** Whether the MediaStore still has a row for [uri]. Reads only the id, never the file. */
    private fun presence(uri: Uri): Presence {
        return try {
            context.contentResolver.query(uri, arrayOf(MediaStore.MediaColumns._ID), null, null, null)
                ?.use { if (it.moveToFirst()) Presence.PRESENT else Presence.GONE }
                ?: Presence.UNKNOWN
        } catch (_: SecurityException) {
            Presence.UNKNOWN
        } catch (_: IllegalArgumentException) {
            // Not a MediaStore item URI at all: nothing the system dialog could delete.
            Presence.GONE
        }
    }

    /**
     * With limited access (Android 14+ "selected photos") a missing row may only mean the item is
     * no longer in the selection, so it must not be reported as deleted.
     */
    private fun hasFullAccess(uri: Uri): Boolean {
        val video = uri.pathSegments.contains("video")
        val access = if (video) PhotoAccess.videos(context) else PhotoAccess.current(context)
        return access == "granted"
    }

    private enum class Presence { PRESENT, GONE, UNKNOWN }

    private data class PhotoRef(val mediaStoreId: String, val uri: Uri)

    private companion object {
        const val TAG = "PhotoManager"
    }
}
