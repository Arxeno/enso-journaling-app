package app.enso.device

import android.os.SystemClock
import android.text.Editable
import android.text.Spanned
import android.text.TextPaint
import android.text.TextWatcher
import android.text.style.CharacterStyle
import android.text.style.UpdateAppearance
import android.widget.EditText
import java.lang.ref.WeakReference
import kotlin.math.roundToInt

/** Longer than this at once is a paste, not handwriting; it arrives dry. */
private const val MOST_AT_ONCE = 80
private const val STEP_MS = 120L

/**
 * "Ink that dries": what was just typed is a shade stronger, and settles to normal ink.
 *
 * It only lays colour over the words. Nothing here ever changes, moves or replaces a
 * character, and if colouring fails for any reason, typing goes on without it.
 */
class DryingInk(
  input: EditText,
  private val fresh: Int,
  private val dry: Int,
  private val dryingMs: Long,
) : TextWatcher {
  private val reference = WeakReference(input)
  private var from = 0
  private var to = 0
  private var ticking = false

  override fun beforeTextChanged(s: CharSequence, start: Int, count: Int, after: Int) = Unit

  override fun onTextChanged(s: CharSequence, start: Int, before: Int, count: Int) {
    from = start
    to = start + count
  }

  override fun afterTextChanged(text: Editable) {
    if (to <= from || to - from > MOST_AT_ONCE || to > text.length) return
    harmlessly {
      // A keyboard replaces the whole word on every letter; one coat is enough.
      for (old in text.getSpans(from, to, WetInk::class.java)) {
        if (text.getSpanStart(old) >= from && text.getSpanEnd(old) <= to) text.removeSpan(old)
      }
      text.setSpan(WetInk(SystemClock.uptimeMillis()), from, to, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
      if (!ticking) {
        ticking = true
        reference.get()?.postDelayed(::settle, STEP_MS)
      }
    }
  }

  private fun settle() {
    ticking = false
    harmlessly {
      val input = reference.get() ?: return
      val text = input.text ?: return
      val now = SystemClock.uptimeMillis()
      val wet = text.getSpans(0, text.length, WetInk::class.java)
      for (ink in wet) {
        val start = text.getSpanStart(ink)
        val end = text.getSpanEnd(ink)
        if (ink.isDry(now) || start >= end) {
          text.removeSpan(ink)
        } else {
          // Setting it again where it is makes Android redraw just those words.
          text.setSpan(ink, start, end, text.getSpanFlags(ink))
        }
      }
      if (wet.any { !it.isDry(now) } && input.isAttachedToWindow) {
        ticking = true
        input.postDelayed(::settle, STEP_MS)
      }
    }
  }

  private inline fun harmlessly(work: () -> Unit) {
    try {
      work()
    } catch (_: RuntimeException) {
      ticking = false
    }
  }

  inner class WetInk(private val writtenAt: Long) : CharacterStyle(), UpdateAppearance {
    fun isDry(now: Long) = now - writtenAt >= dryingMs

    override fun updateDrawState(paint: TextPaint) {
      val age = (SystemClock.uptimeMillis() - writtenAt).toFloat() / dryingMs
      paint.color = blend(fresh, dry, age.coerceIn(0f, 1f))
    }
  }
}

internal fun blend(from: Int, to: Int, amount: Float): Int {
  var color = 0
  for (shift in intArrayOf(24, 16, 8, 0)) {
    val a = from ushr shift and 0xff
    val b = to ushr shift and 0xff
    color = color or ((a + (b - a) * amount).roundToInt() shl shift)
  }
  return color
}
