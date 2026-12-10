package app.photoflow.crash

import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class CrashReporterTest {
    private val device = DeviceInfo("0.2.0", 200, true, "14", 34, "Google", "Pixel 7")

    private fun withDir(block: (File) -> Unit) {
        val dir = File.createTempFile("crash", "").apply {
            delete()
            mkdirs()
        }
        try {
            block(File(dir, "crash"))
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun nothingPendingAtFirst() = withDir { dir ->
        assertNull(CrashReporter(dir, device).pending())
    }

    @Test
    fun keepsOnlyTheNewestReportAndCountsCrashes() = withDir { dir ->
        val reporter = CrashReporter(dir, device)
        reporter.record("main", IllegalStateException("first"))
        reporter.record("main", IllegalArgumentException("second"))
        val report = reporter.pending()!!
        assertTrue(report.contains("Crashes since last report: 2"))
        assertTrue(report.contains("second"))
        assertFalse(report.contains("first"))
        assertTrue(dir.listFiles()!!.size == 2)
    }

    @Test
    fun clearRemovesTheReportAndResetsTheCount() = withDir { dir ->
        val reporter = CrashReporter(dir, device)
        reporter.record("main", IllegalStateException("one"))
        reporter.clear()
        assertNull(reporter.pending())
        reporter.record("main", IllegalStateException("two"))
        assertTrue(reporter.pending()!!.contains("Crashes since last report: 1"))
    }

    @Test
    fun recordNeverThrows() {
        val file = File.createTempFile("not-a-dir", "")
        try {
            CrashReporter(File(file, "crash"), device).record("main", RuntimeException("x"))
        } finally {
            file.delete()
        }
    }
}
