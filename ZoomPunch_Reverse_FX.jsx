// ZoomPunch_Reverse_FX.jsx - ExtendScript para Adobe After Effects
// Incluye: Reverse acelerado + Capa de Ajuste (Motion Tile + Zoom Punch + Ojo de Pez + Blur + Shake + Flash)

(function () {
    var comp = app.project.activeItem;
    if (!comp || !(comp instanceof CompItem)) {
        alert("Abre una composición primero.");
        return;
    }

    var selectedLayers = comp.selectedLayers;
    if (selectedLayers.length === 0) {
        alert("Selecciona la capa de video donde quieres aplicar la transición.");
        return;
    }

    app.beginUndoGroup("Zoom Punch + Reverse Edit");

    var layer = selectedLayers[0];
    var cutTime = comp.time;
    var reverseDuration = 0.35; // Duración del reverse antes del corte (en segundos)
    var impactDuration = 0.45;  // Duración de la recuperación tras el corte

    if (cutTime - reverseDuration < layer.inPoint) {
        alert("Coloca el cabezal al menos 0.35 segundos después del inicio del clip.");
        app.endUndoGroup();
        return;
    }

    // =========================================================
    // 1. CAPA DE VIDEO: REVERSE ACELERADO
    // =========================================================
    var reverseLayer = layer.duplicate();
    reverseLayer.name = layer.name + " [REVERSE]";

    // Recortamos la capa original y ajustamos tiempos de la capa en reversa
    layer.outPoint = cutTime - reverseDuration;
    reverseLayer.inPoint = cutTime - reverseDuration;
    reverseLayer.outPoint = cutTime;

    if (reverseLayer.canSetTimeRemapEnabled) {
        reverseLayer.timeRemapEnabled = true;
        var timeRemap = reverseLayer.property("ADBE Time Remapping");

        var startVal = timeRemap.valueAtTime(reverseLayer.inPoint, false);
        var endVal = timeRemap.valueAtTime(reverseLayer.outPoint, false);

        while (timeRemap.numKeys > 0) {
            timeRemap.removeKey(1);
        }

        // Keyframes invertidos (de final a inicio)
        timeRemap.setValueAtTime(reverseLayer.inPoint, endVal);
        timeRemap.setValueAtTime(reverseLayer.outPoint, startVal);

        // Curva exponencial agresiva (88% de influencia)
        var ease = new KeyframeEase(0, 88);
        timeRemap.setTemporalEaseAtKey(1, [ease], [ease]);
        timeRemap.setTemporalEaseAtKey(2, [ease], [ease]);
    }

    // =========================================================
    // 2. CAPA DE AJUSTE: ZOOM PUNCH + EFECTOS DE IMPACTO
    // =========================================================
    var adjLayer = comp.layers.addSolid(
        new Array(1, 1, 1),
        "AJUSTE_ZoomPunch_FX",
        comp.width,
        comp.height,
        1,
        reverseDuration + impactDuration
    );
    adjLayer.adjustmentLayer = true;
    adjLayer.startTime = cutTime - reverseDuration;
    adjLayer.inPoint = cutTime - reverseDuration;
    adjLayer.outPoint = cutTime + impactDuration;

    // A) Motion Tile (Repetición de mosaico con bordes reflejados para que no salgan bordes negros)
    var motionTile = adjLayer.Effects.addProperty("ADBE Tile");
    if (motionTile) {
        motionTile.property("ADBE Tile-0004").setValue(200); // Output Width: 200%
        motionTile.property("ADBE Tile-0005").setValue(200); // Output Height: 200%
        motionTile.property("ADBE Tile-0006").setValue(true); // Mirror Edges: Activado
    }

    // B) Transformar: Zoom Punch agresivo + Shake en el corte
    var transformFX = adjLayer.Effects.addProperty("ADBE Geometry2");
    if (transformFX) {
        var scaleProp = transformFX.property("ADBE Geometry2-0003"); // Escala
        scaleProp.setValueAtTime(adjLayer.inPoint, 100);
        scaleProp.setValueAtTime(cutTime, 165); // Pico de Zoom Punch (165%) en el corte
        scaleProp.setValueAtTime(adjLayer.outPoint, 100);

        // Suavizado extremo en los keyframes de escala
        var zoomEase = new KeyframeEase(0, 92);
        scaleProp.setTemporalEaseAtKey(1, [zoomEase], [zoomEase]);
        scaleProp.setTemporalEaseAtKey(2, [zoomEase], [zoomEase]);
        scaleProp.setTemporalEaseAtKey(3, [zoomEase], [zoomEase]);

        // Shake automático justo cuando golpea el corte
        var posProp = transformFX.property("ADBE Geometry2-0002");
        posProp.expression =
            "t = time - " + cutTime + ";\n" +
            "if (t >= 0) {\n" +
            "  wiggle(25, 60 * Math.exp(-7.5 * t));\n" +
            "} else {\n" +
            "  value;\n" +
            "}";
    }

    // C) Ojo de pez (Optics Compensation) para sensación de velocidad
    var optics = adjLayer.Effects.addProperty("ADBE Optics Compensation");
    if (optics) {
        optics.property("ADBE Optics Compensation-0002").setValue(true); // Reverse Lens Distortion
        var fov = optics.property("ADBE Optics Compensation-0001");
        fov.setValueAtTime(adjLayer.inPoint, 0);
        fov.setValueAtTime(cutTime, 90);
        fov.setValueAtTime(adjLayer.outPoint, 0);
    }

    // D) Desenfoque direccional (Directional Blur)
    var dirBlur = adjLayer.Effects.addProperty("ADBE Motion Blur");
    if (dirBlur) {
        var blurLen = dirBlur.property("ADBE Motion Blur-0002");
        blurLen.setValueAtTime(adjLayer.inPoint, 0);
        blurLen.setValueAtTime(cutTime, 40);
        blurLen.setValueAtTime(adjLayer.outPoint, 0);
    }

    // E) Flash de impacto (Exposición) justo en el fotograma del corte
    var exposureFX = adjLayer.Effects.addProperty("ADBE Exposure2");
    if (exposureFX) {
        var expProp = exposureFX.property("ADBE Exposure2-0003"); // Exposure
        expProp.setValueAtTime(cutTime - 0.04, 0);
        expProp.setValueAtTime(cutTime, 2.2); // Destello blanco agresivo
        expProp.setValueAtTime(cutTime + 0.15, 0);
    }

    // Activar Motion Blur en capas y composición
    reverseLayer.motionBlur = true;
    adjLayer.motionBlur = true;
    comp.motionBlur = true;

    app.endUndoGroup();
})();
