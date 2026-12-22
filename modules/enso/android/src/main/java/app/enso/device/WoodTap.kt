package app.enso.device

import android.content.Context
import android.media.AudioAttributes
import android.media.SoundPool

/** A1: the wooden-block tap. It counts as an interface sound, so a silenced phone stays silent. */
class WoodTap(context: Context) {
  private var ready = false
  private var wanted = false
  private val pool = SoundPool.Builder()
    .setAudioAttributes(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
        .build(),
    )
    .build()
  private val sound: Int

  init {
    pool.setOnLoadCompleteListener { _, _, status ->
      ready = status == 0
      if (ready && wanted) play()
      wanted = false
    }
    sound = pool.load(context, R.raw.wood_tap, 1)
  }

  fun play() {
    // The first time it is still being read; it sounds as soon as it can.
    if (ready) pool.play(sound, 1f, 1f, 1, 0, 1f) else wanted = true
  }

  fun release() = pool.release()
}
