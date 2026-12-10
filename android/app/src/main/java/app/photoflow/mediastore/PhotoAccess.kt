package app.photoflow.mediastore

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.getcapacitor.JSObject

object PhotoAccess {
    /** Access to photos: `granted`, `limited` (user-selected items only, Android 14+) or `denied`. */
    fun current(context: Context): String {
        return when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> when {
                isGranted(context, Manifest.permission.READ_MEDIA_IMAGES) -> "granted"
                isGranted(context, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) -> "limited"
                else -> "denied"
            }
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ->
                if (isGranted(context, Manifest.permission.READ_MEDIA_IMAGES)) "granted" else "denied"
            else ->
                if (isGranted(context, Manifest.permission.READ_EXTERNAL_STORAGE)) "granted" else "denied"
        }
    }

    /**
     * Access to videos, same values as [current]. Android 12 and older have one storage permission
     * for both, so it follows photo access there.
     */
    fun videos(context: Context): String {
        return when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> when {
                isGranted(context, Manifest.permission.READ_MEDIA_VIDEO) -> "granted"
                // Android also marks USER_SELECTED as granted whenever full photo access is granted.
                // In that case video access was simply never asked for, so it is "denied" (and the
                // scan asks for it), not "limited" to a selection that holds no videos.
                isGranted(context, Manifest.permission.READ_MEDIA_IMAGES) -> "denied"
                isGranted(context, Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED) -> "limited"
                else -> "denied"
            }
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ->
                if (isGranted(context, Manifest.permission.READ_MEDIA_VIDEO)) "granted" else "denied"
            else -> current(context)
        }
    }

    fun payload(context: Context): JSObject {
        return JSObject().put("photos", current(context)).put("videos", videos(context))
    }

    fun aliases(): Array<String> {
        return when {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE -> arrayOf("images", "video", "selected")
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU -> arrayOf("images", "video")
            else -> arrayOf("storage")
        }
    }

    private fun isGranted(context: Context, permission: String): Boolean {
        return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED
    }
}
