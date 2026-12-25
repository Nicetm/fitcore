package com.fitcore.coach;

import android.os.Bundle;
import android.view.View;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(WaterRemindersPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        // Android estira toda la vista web en los bordes, con la barra de abajo incluida. El estiramiento lo hace
        // la app solo sobre el contenido de las pestañas (PullToRefresh), así que el de Android se desactiva.
        getBridge().getWebView().setOverScrollMode(View.OVER_SCROLL_NEVER);
    }
}
