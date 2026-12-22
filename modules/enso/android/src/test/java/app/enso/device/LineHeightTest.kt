package app.enso.device

import android.app.Activity
import android.graphics.Paint
import android.text.SpannableString
import android.text.Spanned
import android.text.style.LineHeightSpan
import android.view.View.MeasureSpec.EXACTLY
import android.view.View.MeasureSpec.makeMeasureSpec
import android.widget.EditText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

private const val HEIGHT = 62

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [29, 35])
@GraphicsMode(GraphicsMode.Mode.NATIVE) // real fonts, or no line would have a real height
class LineHeightTest {
  private fun page(): EditText {
    val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
    return EditText(activity).also {
      activity.setContentView(it)
      it.layOut()
    }
  }

  private fun EditText.layOut() {
    measure(makeMeasureSpec(608, EXACTLY), makeMeasureSpec(900, EXACTLY))
    layout(0, 0, 608, 900)
  }

  private fun EditText.baselines(): List<Int> {
    layOut()
    return (0 until layout.lineCount).map(layout::getLineBaseline)
  }

  private fun List<Int>.steps() = zipWithNext { above, below -> below - above }

  @Test
  fun whatIsTypedOnAnEmptyPageHasTheHeight() {
    val input = page()
    input.append("s")
    input.spaceLines(HEIGHT)
    input.append("low morning\n- walked to the market, the long way round\n\n- felt lighter")
    val steps = input.baselines().steps()
    assertEquals(List(steps.size) { HEIGHT }, steps)
    assertEquals("slow morning\n- walked to the market, the long way round\n\n- felt lighter", input.text.toString())
  }

  @Test
  fun itLooksLikeThePageOpenedAgain() {
    val text = "slow morning\n- walked\n- felt lighter"
    val typed = page().apply { append(text) }
    val natural = typed.baselines()
    typed.spaceLines(HEIGHT)
    val fromJavaScript = SpannableString(text).apply {
      setSpan(LikeReactNative(HEIGHT), 0, length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
    }
    val opened = page().apply { append(fromJavaScript) }
    assertNotEquals(HEIGHT, natural.steps().first())
    assertEquals(listOf(HEIGHT, HEIGHT), opened.baselines().steps())
    assertEquals(opened.baselines().steps(), typed.baselines().steps())
  }

  /** The sums of React Native's own CustomLineHeightSpan, which can't be used from here. */
  private class LikeReactNative(private val height: Int) : LineHeightSpan {
    override fun chooseHeight(text: CharSequence, start: Int, end: Int, top: Int, v: Int, font: Paint.FontMetricsInt) {
      val leading = height - (font.descent - font.ascent)
      font.ascent -= leading - Math.floorDiv(leading, 2)
      font.descent += Math.floorDiv(leading, 2)
      if (start == 0) font.top = font.ascent
      if (end == text.length) font.bottom = font.descent
    }
  }
}
