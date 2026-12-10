package app.photoflow.crash

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Process
import android.util.Log
import androidx.appcompat.app.AlertDialog
import app.photoflow.R
import java.io.File
import kotlin.system.exitProcess

/**
 * Android side of crash reports: installs the crash handler and, on the next launch, asks the user
 * whether to e-mail the saved report. Nothing is sent without the user pressing Send in their mail app.
 */
object CrashReports {
    private const val TAG = "SafekeepCrash"
    private const val KEEP_BLUE = "#2f5bea" // --pf-keep

    @Volatile
    private var reporter: CrashReporter? = null

    fun install(context: Context) {
        val app = context.applicationContext
        val crashReporter = CrashReporter(File(app.filesDir, "crash"), deviceInfo(app))
        reporter = crashReporter
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            crashReporter.record(thread.name, error)
            // Let Android end the app as usual (and Play Console record the crash).
            if (previous != null) {
                previous.uncaughtException(thread, error)
            } else {
                Process.killProcess(Process.myPid())
                exitProcess(10)
            }
        }
    }

    fun showIfPending(activity: Activity) {
        val crashReporter = reporter ?: return
        val report = crashReporter.pending() ?: return
        val dialog = AlertDialog.Builder(activity)
            .setTitle(R.string.crash_dialog_title)
            .setMessage(R.string.crash_dialog_message)
            .setCancelable(false)
            .setPositiveButton(R.string.crash_send) { _, _ ->
                send(activity, report)
                crashReporter.clear()
            }
            .setNegativeButton(R.string.crash_not_now) { _, _ -> crashReporter.clear() }
            .create()
        dialog.setCanceledOnTouchOutside(false)
        dialog.show()
        val blue = Color.parseColor(KEEP_BLUE)
        dialog.getButton(AlertDialog.BUTTON_POSITIVE)?.setTextColor(blue)
        dialog.getButton(AlertDialog.BUTTON_NEGATIVE)?.setTextColor(blue)
    }

    private fun send(activity: Activity, report: String) {
        val address = activity.getString(R.string.crash_report_email)
        val subject = activity.getString(R.string.crash_report_subject, appVersion(activity))
        val mail = Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:")).apply {
            putExtra(Intent.EXTRA_EMAIL, arrayOf(address))
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, report)
        }
        try {
            activity.startActivity(mail)
            return
        } catch (_: ActivityNotFoundException) {
            Log.w(TAG, "No mail app; offering the share sheet")
        }
        val share = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_EMAIL, arrayOf(address))
            putExtra(Intent.EXTRA_SUBJECT, subject)
            putExtra(Intent.EXTRA_TEXT, report)
        }
        try {
            activity.startActivity(Intent.createChooser(share, activity.getString(R.string.crash_share_title)))
        } catch (error: ActivityNotFoundException) {
            Log.w(TAG, "No app can send the crash report", error)
        }
    }

    private fun appVersion(context: Context): String = try {
        context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "?"
    } catch (_: Exception) {
        "?"
    }

    private fun deviceInfo(context: Context): DeviceInfo {
        val info = try {
            context.packageManager.getPackageInfo(context.packageName, 0)
        } catch (_: Exception) {
            null
        }
        @Suppress("DEPRECATION")
        val versionCode = when {
            info == null -> 0L
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.P -> info.longVersionCode
            else -> info.versionCode.toLong()
        }
        return DeviceInfo(
            versionName = info?.versionName ?: "?",
            versionCode = versionCode,
            debug = (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0,
            androidRelease = Build.VERSION.RELEASE ?: "?",
            sdkInt = Build.VERSION.SDK_INT,
            manufacturer = Build.MANUFACTURER ?: "",
            model = Build.MODEL ?: "?",
        )
    }
}
