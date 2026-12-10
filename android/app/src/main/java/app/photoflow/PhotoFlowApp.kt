package app.photoflow

import android.app.Application
import app.photoflow.crash.CrashReports

/** Runs on every launch, including WorkManager background starts, so every crash is caught. */
class PhotoFlowApp : Application() {
    override fun onCreate() {
        super.onCreate()
        CrashReports.install(this)
    }
}
