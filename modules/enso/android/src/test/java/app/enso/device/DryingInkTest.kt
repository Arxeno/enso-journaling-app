package app.enso.device

import android.app.Activity
import android.os.Looper
import android.text.SpannableStringBuilder
import android.text.TextPaint
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

private const val FRESH = 0xFF12110F.toInt()
private const val DRY = 0xFF2B2A27.toInt()

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [29, 35])
class DryingInkTest {
  private lateinit var input: EditText

  @Before
  fun setUp() {
    val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
    input = EditText(activity)
    activity.setContentView(input)
    input.addTextChangedListener(DryingInk(input, FRESH, DRY, 3000))
  }

  private fun wet() = input.text.getSpans(0, input.length(), DryingInk.WetInk::class.java).map {
    input.text.substring(input.text.getSpanStart(it), input.text.getSpanEnd(it))
  }
  private fun colorOf(index: Int): Int {
    val paint = TextPaint().apply { color = DRY }
    input.text.getSpans(index, index + 1, DryingInk.WetInk::class.java).forEach { it.updateDrawState(paint) }
    return paint.color
  }
  private fun pass(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

  @Test
  fun typedWordsStartFreshAndSettle() {
    input.append("slow")
    assertEquals(listOf("slow"), wet())
    assertEquals(FRESH, colorOf(0))
    pass(1500)
    assertTrue(colorOf(0) != FRESH && colorOf(0) != DRY)
    pass(1700)
    assertEquals(emptyList<String>(), wet())
    assertEquals("slow", input.text.toString())
  }

  @Test
  fun aKeyboardComposingAWordLeavesOneCoatAndTheExactText() {
    val keyboard = input.onCreateInputConnection(EditorInfo())!!
    for (part in listOf("m", "mo", "mor", "morn")) keyboard.setComposingText(part, 1)
    assertEquals(listOf("morn"), wet())
    keyboard.commitText("morning ", 1)
    keyboard.setComposingText("w", 1)
    keyboard.setComposingText("wa", 1)
    keyboard.finishComposingText()
    assertEquals("morning wa", input.text.toString())
    assertEquals(input.length(), input.selectionEnd)
    keyboard.deleteSurroundingText(3, 0)
    pass(1000)
    assertEquals("morning", input.text.toString())
  }

  @Test
  fun longTextStaysExactlyAsTypedThroughEditsWhileDrying() {
    val expected = StringBuilder("word ".repeat(10_000))
    input.setText(expected.toString())
    assertEquals(emptyList<String>(), wet())
    val random = java.util.Random(7)
    repeat(300) {
      val at = random.nextInt(input.length())
      if (random.nextInt(3) == 0) {
        val end = minOf(at + random.nextInt(6), input.length())
        input.text.delete(at, end)
        expected.delete(at, end)
      } else {
        input.text.insert(at, "ink ☔")
        expected.insert(at, "ink ☔")
      }
      pass(50)
    }
    assertEquals(expected.toString(), input.text.toString())
    pass(4000)
    assertEquals(expected.toString(), input.text.toString())
    assertEquals(emptyList<String>(), wet())
  }

  @Test
  fun aPasteArrivesDry() {
    input.append("x".repeat(500))
    assertEquals(emptyList<String>(), wet())
  }

  @Test
  fun textThatRefusesColourIsStillTyped() {
    input.setEditableFactory(object : android.text.Editable.Factory() {
      override fun newEditable(source: CharSequence) = object : SpannableStringBuilder(source) {
        override fun setSpan(what: Any, start: Int, end: Int, flags: Int) {
          if (what is DryingInk.WetInk) throw IllegalStateException("no")
          super.setSpan(what, start, end, flags)
        }
      }
    })
    input.setText("")
    input.append("still here")
    assertEquals("still here", input.text.toString())
  }
}
