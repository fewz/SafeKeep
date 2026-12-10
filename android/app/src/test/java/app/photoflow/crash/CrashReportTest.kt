package app.photoflow.crash

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Date
import java.util.TimeZone

class CrashReportTest {
    private val device = DeviceInfo(
        versionName = "0.2.0",
        versionCode = 200,
        debug = false,
        androidRelease = "14",
        sdkInt = 34,
        manufacturer = "Google",
        model = "Pixel 7",
    )

    private fun build(error: Throwable, count: Int = 1, thread: String = "main") = CrashReport.build(
        device,
        thread,
        error,
        count,
        time = Date(1_765_361_000_000),
        timeZone = TimeZone.getTimeZone("GMT+07:00"),
    )

    @Test
    fun headerHasVersionDeviceAndCount() {
        val report = build(IllegalStateException("boom"), count = 3)
        val lines = report.lines()
        assertEquals("Safekeep crash report", lines[0])
        assertEquals("App: 0.2.0 (200)  release", lines[1])
        assertEquals("Android: 14 (API 34)", lines[2])
        assertEquals("Device: Google Pixel 7", lines[3])
        assertTrue(lines[4].startsWith("Time: 2025-12-10 "))
        assertTrue(lines[4].endsWith("(+07:00)"))
        assertEquals("Thread: main", lines[5])
        assertEquals("Crashes since last report: 3", lines[6])
        assertTrue(report.contains("java.lang.IllegalStateException: boom"))
    }

    @Test
    fun includesTheCauseChainAndScrubsMessages() {
        val root = java.io.IOException("Failed to connect to cloud.example.com/10.0.0.2:443")
        val report = build(RuntimeException("upload of IMG_1.jpg failed", root))
        assertTrue(report.contains("java.lang.RuntimeException: upload of [file].jpg failed"))
        assertTrue(report.contains("Caused by: java.io.IOException: Failed to connect to [server]/[ip]:443"))
        assertFalse(report.contains("example.com"))
        assertTrue(report.contains("    at app.photoflow.crash.CrashReportTest."))
    }

    @Test
    fun scrubsTheThreadName() {
        val report = build(RuntimeException(), thread = "OkHttp https://cloud.example.com/x.jpg")
        assertTrue(report.contains("Thread: OkHttp https://[server]/[path]"))
    }

    @Test
    fun limitsFramesPerCause() {
        val error = RuntimeException("deep")
        error.stackTrace = Array(100) { StackTraceElement("app.photoflow.Deep", "level$it", "Deep.kt", it) }
        val report = build(error)
        assertTrue(report.contains("level39"))
        assertFalse(report.contains("level40("))
        assertTrue(report.contains("    ... 60 more"))
    }

    @Test
    fun capsTheLength() {
        var error: Throwable? = null
        repeat(10) {
            val next = RuntimeException("x".repeat(5_000), error)
            next.stackTrace = Array(40) { i -> StackTraceElement("app.photoflow.Long", "m$i", "Long.kt", i) }
            error = next
        }
        val report = build(error!!)
        assertTrue(report.length <= CrashReport.MAX_LENGTH)
        assertTrue(report.startsWith("Safekeep crash report"))
        assertTrue(report.trimEnd().endsWith(CrashReport.SHORTENED))
    }

    @Test
    fun survivesACauseLoop() {
        val a = RuntimeException("a")
        val b = RuntimeException("b", a)
        a.initCause(b)
        val report = build(b)
        assertEquals(1, Regex("Caused by: java.lang.RuntimeException: a").findAll(report).count())
    }
}
