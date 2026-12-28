package work.comf.fastcloud.mobile;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.*;
import android.media.projection.*;
import android.os.*;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.util.concurrent.atomic.AtomicReference;

/** Short, user-authorised playback capture. No display or microphone source. */
@androidx.annotation.RequiresApi(29)
public final class RecognitionService extends Service {
  private static final String CHANNEL = "track_recognition";
  private static final AtomicReference<PluginCall> REQUEST = new AtomicReference<>();
  private volatile boolean stopped;
  private PluginCall current;

  static boolean begin(PluginCall call) {
    return REQUEST.compareAndSet(null, call);
  }

  static boolean pending(PluginCall call) {
    return REQUEST.get() == call;
  }

  static void fail(PluginCall call, String message) {
    if (call != null && REQUEST.compareAndSet(call, null)) call.reject(message);
  }

  static void cancel(long id) {
    PluginCall call = REQUEST.get();
    if (call != null && call.getLong("id", 0L) == id) fail(call, "cancelled");
  }

  @Override public android.os.IBinder onBind(Intent intent) { return null; }

  @Override public int onStartCommand(Intent intent, int flags, int startId) {
    PluginCall call = REQUEST.get();
    if (call == null || intent == null || intent.getLongExtra("id", -1L) != call.getLong("id", 0L)) {
      stopSelf(startId);
      return START_NOT_STICKY;
    }
    current = call;
    try {
      NotificationManager manager = getSystemService(NotificationManager.class);
      manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Veirune", NotificationManager.IMPORTANCE_LOW));
      Notification notification = new Notification.Builder(this, CHANNEL)
        .setContentTitle("Veirune").setContentText("♫  •  8 s")
        .setSmallIcon(android.R.drawable.ic_media_play).setOngoing(true).build();
      startForeground(827, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION);
      Intent token = intent.getParcelableExtra("token");
      MediaProjection projection = getSystemService(MediaProjectionManager.class).getMediaProjection(Activity.RESULT_OK, token);
      if (projection == null) throw new IllegalStateException();
      projection.registerCallback(new MediaProjection.Callback() {
        @Override public void onStop() { fail(call, "cancelled"); }
      }, new Handler(Looper.getMainLooper()));
      new Thread(() -> record(call, projection, startId), "TrackRecognition").start();
    } catch (RuntimeException error) {
      fail(call, "permission");
      stopSelf(startId);
    }
    return START_NOT_STICKY;
  }

  @android.annotation.SuppressLint("MissingPermission")
  private void record(PluginCall call, MediaProjection projection, int startId) {
    AudioRecord recorder = null;
    try {
      AudioPlaybackCaptureConfiguration config = new AudioPlaybackCaptureConfiguration.Builder(projection)
        .addMatchingUsage(AudioAttributes.USAGE_MEDIA).addMatchingUsage(AudioAttributes.USAGE_GAME)
        .addMatchingUsage(AudioAttributes.USAGE_UNKNOWN).build();
      AudioFormat format = new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT)
        .setSampleRate(16000).setChannelMask(AudioFormat.CHANNEL_IN_MONO).build();
      recorder = new AudioRecord.Builder().setAudioPlaybackCaptureConfig(config)
        .setAudioFormat(format).setBufferSizeInBytes(64000).build();
      byte[] samples = new byte[8 * 32000];
      int offset = 0;
      recorder.startRecording();
      long deadline = SystemClock.elapsedRealtime() + 9000L;
      while (!stopped && pending(call) && offset < samples.length && SystemClock.elapsedRealtime() < deadline) {
        int count = recorder.read(samples, offset, samples.length - offset, AudioRecord.READ_NON_BLOCKING);
        if (count < 0) throw new IllegalStateException();
        offset += count;
        SystemClock.sleep(40L);
      }
      if (REQUEST.compareAndSet(call, null)) {
        JSObject result = new JSObject();
        result.put("pcm", Base64.encodeToString(samples, 0, offset, Base64.NO_WRAP));
        call.resolve(result);
      }
    } catch (RuntimeException error) {
      fail(call, "capture");
    } finally {
      if (recorder != null) recorder.release();
      projection.stop();
      stopSelf(startId);
    }
  }

  @Override public void onDestroy() {
    stopped = true;
    fail(current, "cancelled");
    super.onDestroy();
  }
}
