package com.fitcore.coach;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationManagerCompat;
import org.json.JSONException;

/** «Sí» o «No» del aviso de agua: guarda la respuesta y quita la notificación, sin abrir la app. */
public class WaterActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        int id = intent.getIntExtra(WaterNotifications.EXTRA_ID, -1);
        if (id < 0) return;
        try {
            WaterReminderStore.recordAnswer(context, id, intent.getBooleanExtra(WaterNotifications.EXTRA_DRANK, false));
        } catch (JSONException error) {
            // Sin respuesta guardada no hay nada que contar; el aviso igual se quita.
        }
        NotificationManagerCompat.from(context).cancel(id);
        WaterRemindersPlugin.notifyAnswered();
    }
}
