package app.enso.device

import android.app.NotificationManager
import android.content.Context
import android.graphics.Color
import android.widget.EditText
import com.facebook.react.bridge.ReactContext
import com.facebook.react.uimanager.PixelUtil
import com.facebook.react.uimanager.UIManagerHelper
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.WeakHashMap
import kotlin.math.ceil

class EnsoModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()
  private var woodTap: WoodTap? = null

  /** Holds neither the inputs nor, through them, the screens they were on. */
  private val inks = WeakHashMap<EditText, DryingInk>()

  override fun definition() = ModuleDefinition {
    Name("Enso")

    /** Fresh words in a text input settle from one colour to the other; 0 ms stops it. False if there is no such input. */
    AsyncFunction("dryInk") { viewTag: Int, fresh: String, dry: String, millis: Int ->
      val input = findInput(viewTag) ?: return@AsyncFunction false
      inks.remove(input)?.let(input::removeTextChangedListener)
      if (millis > 0) {
        DryingInk(input, Color.parseColor(fresh), Color.parseColor(dry), millis.toLong()).also {
          inks[input] = it
          input.addTextChangedListener(it)
        }
      }
      true
    }.runOnQueue(Queues.MAIN)

    /** The line height of a text input that started empty, in the units of a React Native style. False if there is no such input. */
    AsyncFunction("spaceLines") { viewTag: Int, lineHeight: Float ->
      val input = findInput(viewTag) ?: return@AsyncFunction false
      input.spaceLines(ceil(PixelUtil.toPixelFromSP(lineHeight)).toInt())
      true
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("woodTap") {
      (woodTap ?: WoodTap(context).also { woodTap = it }).play()
    }.runOnQueue(Queues.MAIN)

    /** Every day at this many minutes past midnight, or never if null. Safe to call again. */
    AsyncFunction("setReminder") { minutes: Int? ->
      Reminder.set(context, minutes)
    }

    AsyncFunction<Boolean>("canNotify") {
      context.getSystemService(NotificationManager::class.java).areNotificationsEnabled()
    }

    OnDestroy {
      woodTap?.release()
      woodTap = null
    }
  }

  private fun findInput(viewTag: Int): EditText? {
    val reactContext = context as? ReactContext ?: return null
    return UIManagerHelper.getUIManagerForReactTag(reactContext, viewTag)?.resolveView(viewTag) as? EditText
  }
}
