package com.fitcore.coach;

import android.content.Intent;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONException;

/**
 * Avisos de agua nativos: se programan desde la app y salen con la app cerrada. Sus botones «Sí» y «No» se
 * responden en la notificación; las respuestas esperan aquí hasta que la app las lee.
 */
@CapacitorPlugin(name = "WaterReminders")
public class WaterRemindersPlugin extends Plugin {

    /** El plugin de la app abierta, si la hay: para avisarle al momento de una respuesta dada en la notificación. */
    private static WaterRemindersPlugin running;

    @Override
    public void load() {
        running = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (running == this) running = null;
    }

    /**
     * Se respondió un aviso desde la notificación. Con la app abierta (por ejemplo, bajando la barra mientras se usa)
     * no hay un «volver a la app» que la haga leer las respuestas, así que se le avisa para que las cuente ya.
     */
    static void notifyAnswered() {
        WaterRemindersPlugin plugin = running;
        if (plugin != null) plugin.notifyListeners("waterAnswered", new JSObject());
    }
    /** Reemplaza todos los avisos de agua: `reminders` trae id, at (ms), day, title y body de cada uno. */
    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray reminders = call.getArray("reminders");
        if (reminders == null) {
            call.reject("Faltan los avisos.");
            return;
        }
        try {
            WaterReminderStore.replace(getContext(), reminders);
            call.resolve();
        } catch (JSONException error) {
            call.reject("Avisos inválidos.", error);
        }
    }

    /** Respuestas dadas desde la notificación con la app cerrada; se entregan una sola vez. */
    @PluginMethod
    public void takeAnswers(PluginCall call) {
        JSONArray answers = WaterReminderStore.takeAnswers(getContext());
        JSObject result = new JSObject();
        result.put("answers", answers);
        call.resolve(result);
    }

    /**
     * Avisos de agua que siguen en la barra sin responder: se quitan (la app hace la pregunta) y se informa si
     * cuántos había.
     */
    @PluginMethod
    public void takeShown(PluginCall call) {
        JSObject result = new JSObject();
        result.put("count", WaterNotifications.dismissShown(getContext()));
        call.resolve(result);
    }

    /** Tocar el aviso abre la app (también cuando estaba cerrada): se avisa a la pantalla para que pregunte. */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        if (WaterNotifications.ACTION_OPEN.equals(intent.getAction())) {
            notifyListeners("waterReminderOpened", new JSObject(), true);
        }
    }
}
