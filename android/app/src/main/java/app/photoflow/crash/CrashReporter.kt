package app.photoflow.crash

import java.io.File

/**
 * Keeps the newest crash report in the app's private storage until the user sends or dismisses it.
 * Only one report is kept; a counter says how many crashes happened since the last prompt.
 */
class CrashReporter(private val directory: File, private val device: DeviceInfo) {
    private val reportFile get() = File(directory, REPORT_FILE)
    private val countFile get() = File(directory, COUNT_FILE)

    /** Called from the uncaught-exception handler: must be quick and must never throw. */
    fun record(threadName: String, error: Throwable) {
        try {
            directory.mkdirs()
            val count = readCount() + 1
            countFile.writeText(count.toString())
            reportFile.writeText(CrashReport.build(device, threadName, error, count))
        } catch (_: Throwable) {
            // Nothing useful can be done while the process is dying.
        }
    }

    fun pending(): String? = try {
        reportFile.takeIf { it.isFile }?.readText()?.takeIf { it.isNotBlank() }
    } catch (_: Exception) {
        null
    }

    fun clear() {
        reportFile.delete()
        countFile.delete()
    }

    private fun readCount(): Int = try {
        countFile.takeIf { it.isFile }?.readText()?.trim()?.toIntOrNull() ?: 0
    } catch (_: Exception) {
        0
    }

    companion object {
        const val REPORT_FILE = "last-crash.txt"
        const val COUNT_FILE = "crash-count"
    }
}
