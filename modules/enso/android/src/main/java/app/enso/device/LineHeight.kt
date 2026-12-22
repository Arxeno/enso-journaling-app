package app.enso.device

import android.widget.TextView

/**
 * Gives every line of the text this height, as measured from one baseline to the next.
 *
 * React Native gives a line height only to text that comes from JavaScript. On a page
 * that opens empty there is none, so what is typed there would stand closer together
 * until the page is opened again.
 *
 * It is the view that spaces the lines, not a LineHeightSpan on the words, which is how
 * React Native does it: with such a span Android lays out the whole text again on every
 * letter, some thirty times the work in an entry of 10,000 words.
 */
internal fun TextView.spaceLines(height: Int) {
  val font = paint.fontMetricsInt
  setLineSpacing((height - (font.descent - font.ascent)).toFloat(), 1f)
}
