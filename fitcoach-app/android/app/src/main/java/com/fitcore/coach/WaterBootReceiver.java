package com.fitcore.coach;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONException;

/** Al reiniciar el teléfono Android borra las alarmas: se vuelven a programar los avisos de agua que quedaban. */
public class WaterBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            WaterReminderStore.restore(context);
        } catch (JSONException error) {
            // Con la lista dañada no se reprograma nada; la app la rehace al abrirse.
        }
    }
}
