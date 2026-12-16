/**
 * Godspeed After Effects ExtendScript Host
 */

function createGodspeedLayer(layerType) {
    var comp = app.project ? app.project.activeItem : null;
    if (!(comp instanceof CompItem)) {
        alert("Please select or open an active composition.");
        return;
    }

    app.beginUndoGroup("Create " + layerType + " Layer");

    try {
        var selectedLayers = comp.selectedLayers;
        var startTime = 0;
        var outPoint = comp.duration;
        var duration = comp.duration;
        var topmostLayer = null;
        var hasSelection = selectedLayers && selectedLayers.length > 0;

        if (hasSelection) {
            // Store reference to the uppermost selected layer before adding newLayer
            topmostLayer = selectedLayers[0];
            var minInPoint = selectedLayers[0].inPoint;
            var maxOutPoint = selectedLayers[0].outPoint;

            for (var i = 1; i < selectedLayers.length; i++) {
                var l = selectedLayers[i];
                if (l.inPoint < minInPoint) {
                    minInPoint = l.inPoint;
                }
                if (l.outPoint > maxOutPoint) {
                    maxOutPoint = l.outPoint;
                }
                if (l.index < topmostLayer.index) {
                    topmostLayer = l;
                }
            }

            startTime = minInPoint;
            outPoint = maxOutPoint;
            duration = maxOutPoint - minInPoint;
            if (duration <= 0) {
                duration = comp.frameDuration; // Fallback safeguard
            }
        }

        var newLayer = null;

        if (layerType === "Null") {
            newLayer = comp.layers.addNull(duration);
        } else if (layerType === "Adjustment") {
            newLayer = comp.layers.addSolid([1, 1, 1], "Adjustment Layer", comp.width, comp.height, comp.pixelAspect, duration);
            newLayer.adjustmentLayer = true;
        } else if (layerType === "Solid") {
            newLayer = comp.layers.addSolid([1, 1, 1], "White Solid", comp.width, comp.height, comp.pixelAspect, duration);
            // Add Fill effect and explicitly set its color to pure white [1, 1, 1] (#FFFFFF)
            try {
                var effects = newLayer.property("ADBE Effect Parade") || newLayer.property("Effects");
                var fillEffect = effects ? (effects.addProperty("ADBE Fill") || effects.addProperty("Fill")) : null;
                if (fillEffect) {
                    var colorProp = fillEffect.property("ADBE Fill-0002") || fillEffect.property("Color");
                    if (colorProp) {
                        try {
                            colorProp.setValue([1, 1, 1, 1]);
                        } catch (eVal) {
                            try {
                                colorProp.setValue([1, 1, 1]);
                            } catch (eVal2) {}
                        }
                    }
                }
            } catch (errEffect) {
                try {
                    var fallbackEffects = newLayer.property("ADBE Effect Parade") || newLayer.property("Effects");
                    var fallbackFill = fallbackEffects ? fallbackEffects.addProperty("Fill") : null;
                    if (fallbackFill) {
                        var fbColor = fallbackFill.property("ADBE Fill-0002") || fallbackFill.property("Color");
                        if (fbColor) {
                            try {
                                fbColor.setValue([1, 1, 1, 1]);
                            } catch (eVal3) {
                                try {
                                    fbColor.setValue([1, 1, 1]);
                                } catch (eVal4) {}
                            }
                        }
                    }
                } catch (e2) {}
            }
        } else if (layerType === "Shape") {
            newLayer = comp.layers.addShape();
        } else if (layerType === "Text") {
            newLayer = comp.layers.addText("Text Layer");
        } else if (layerType === "Camera") {
            // comp.layers.addCamera(name, centerPoint)
            newLayer = comp.layers.addCamera("Camera", [comp.width / 2, comp.height / 2]);
        }

        if (newLayer) {
            // Adjust timing and positioning
            if (hasSelection && topmostLayer) {
                // If the layer type doesn't accept duration in its constructor (Shape, Text, Camera)
                // or if we need exact alignment:
                newLayer.startTime = startTime;
                newLayer.inPoint = startTime;
                newLayer.outPoint = outPoint;

                // Move directly above the topmost selected layer
                newLayer.moveBefore(topmostLayer);

                // If Null layer, parent all previously selected layers to this new Null
                if (layerType === "Null") {
                    for (var p = 0; p < selectedLayers.length; p++) {
                        var targetLayer = selectedLayers[p];
                        if (targetLayer && targetLayer !== newLayer && !targetLayer.locked) {
                            try {
                                targetLayer.parent = newLayer;
                            } catch (eParent) {}
                        }
                    }
                }
            } else {
                // Full comp length
                newLayer.startTime = 0;
                newLayer.inPoint = 0;
                newLayer.outPoint = comp.duration;
            }

            // Deselect previous selection and select the newly created layer
            for (var s = 0; s < comp.selectedLayers.length; s++) {
                comp.selectedLayers[s].selected = false;
            }
            newLayer.selected = true;
        }
    } catch (e) {
        alert("Error creating layer: " + e.toString());
    } finally {
        app.endUndoGroup();
    }
}

/**
 * Vector 3D rotation helpers for 3D and 2D layers
 */
function rotateVectorX(v, angleDeg) {
    if (!angleDeg) return v;
    var rad = angleDeg * Math.PI / 180;
    var c = Math.cos(rad);
    var s = Math.sin(rad);
    return [
        v[0],
        v[1] * c - v[2] * s,
        v[1] * s + v[2] * c
    ];
}

function rotateVectorY(v, angleDeg) {
    if (!angleDeg) return v;
    var rad = angleDeg * Math.PI / 180;
    var c = Math.cos(rad);
    var s = Math.sin(rad);
    return [
        v[0] * c + v[2] * s,
        v[1],
        -v[0] * s + v[2] * c
    ];
}

function rotateVectorZ(v, angleDeg) {
    if (!angleDeg) return v;
    var rad = angleDeg * Math.PI / 180;
    var c = Math.cos(rad);
    var s = Math.sin(rad);
    return [
        v[0] * c - v[1] * s,
        v[0] * s + v[1] * c,
        v[2]
    ];
}

/**
 * Safely sets a property value, creating a keyframe if animated or setting base value if static
 */
function setPropertyValueSafe(prop, val, time) {
    if (!prop) return;
    try {
        if (prop.numKeys > 0) {
            prop.setValueAtTime(time, val);
        } else {
            prop.setValue(val);
        }
    } catch (e) {
        try {
            prop.setValue(val);
        } catch (e2) {}
    }
}

/**
 * Returns the 2D bounding box of any layer in layer local space
 */
function getLayerBoundingBox(layer, time) {
    // 1. TextLayer
    if (layer instanceof TextLayer) {
        try {
            var tr = layer.sourceRectAtTime(time, false);
            return {
                left: tr.left,
                top: tr.top,
                width: tr.width,
                height: tr.height,
                valid: true
            };
        } catch (eText) {}
    }

    // 2. ShapeLayer
    if (layer instanceof ShapeLayer) {
        try {
            var sr = layer.sourceRectAtTime(time, false);
            return {
                left: sr.left,
                top: sr.top,
                width: sr.width,
                height: sr.height,
                valid: true
            };
        } catch (eShape) {}
    }

    // 3. AVLayer (Solid, Footage, Comp, Null, Adjustment)
    if (typeof layer.width === "number" && typeof layer.height === "number" && layer.width > 0 && layer.height > 0) {
        return {
            left: 0,
            top: 0,
            width: layer.width,
            height: layer.height,
            valid: true
        };
    }

    // 4. General fallback with sourceRectAtTime
    try {
        if (typeof layer.sourceRectAtTime === "function") {
            var fr = layer.sourceRectAtTime(time, false);
            return {
                left: fr.left,
                top: fr.top,
                width: fr.width,
                height: fr.height,
                valid: true
            };
        }
    } catch (eFallback) {}

    return { left: 0, top: 0, width: 0, height: 0, valid: false };
}

/**
 * Adjusts a single layer's anchor point to the specified bounding box UV coordinate (0.0 to 1.0)
 * without altering its visual position on screen, scale, or rotation.
 */
function setSingleLayerAnchorPoint(layer, time, u, v) {
    if (!layer || layer.locked) {
        return;
    }
    // Skip camera and light layers as they do not have 2D bounding boxes or standard anchor points
    if (layer instanceof CameraLayer || layer instanceof LightLayer) {
        return;
    }

    var tg = layer.property("ADBE Transform Group") || layer.transform;
    if (!tg) {
        return;
    }

    var apProp = tg.property("ADBE Anchor Point") || (layer.transform ? layer.transform.anchorPoint : null);
    var posProp = tg.property("ADBE Position") || (layer.transform ? layer.transform.position : null);
    if (!apProp || !posProp) {
        return;
    }

    var bbox = getLayerBoundingBox(layer, time);
    if (!bbox || !bbox.valid) {
        return;
    }

    var targetX = bbox.left + u * bbox.width;
    var targetY = bbox.top + v * bbox.height;

    var curAP = apProp.value;
    var deltaX = targetX - curAP[0];
    var deltaY = targetY - curAP[1];
    var deltaZ = 0;

    // If anchor point is virtually already at target, skip
    if (Math.abs(deltaX) < 0.0001 && Math.abs(deltaY) < 0.0001) {
        return;
    }

    var scaleProp = tg.property("ADBE Scale") || (layer.transform ? layer.transform.scale : null);
    var curScale = scaleProp ? scaleProp.value : [100, 100, 100];
    var sx = curScale[0] / 100;
    var sy = curScale[1] / 100;
    var sz = (curScale.length > 2 ? curScale[2] : 100) / 100;

    var vec = [deltaX * sx, deltaY * sy, deltaZ * sz];

    if (layer.threeDLayer) {
        var orientProp = tg.property("ADBE Orientation") || (layer.transform ? layer.transform.orientation : null);
        var rxProp = tg.property("ADBE Rotate X") || (layer.transform ? layer.transform.xRotation : null);
        var ryProp = tg.property("ADBE Rotate Y") || (layer.transform ? layer.transform.yRotation : null);
        var rzProp = tg.property("ADBE Rotate Z") || (layer.transform ? layer.transform.zRotation : null);

        var orient = orientProp ? orientProp.value : [0, 0, 0];
        var rx = rxProp ? rxProp.value : 0;
        var ry = ryProp ? ryProp.value : 0;
        var rz = rzProp ? rzProp.value : 0;

        // Apply 3D Orientation (X, then Y, then Z)
        vec = rotateVectorX(vec, orient[0]);
        vec = rotateVectorY(vec, orient[1]);
        vec = rotateVectorZ(vec, orient[2]);

        // Apply 3D Rotation (X, then Y, then Z)
        vec = rotateVectorX(vec, rx);
        vec = rotateVectorY(vec, ry);
        vec = rotateVectorZ(vec, rz);
    } else {
        var rotProp = tg.property("ADBE Rotate Z") || tg.property("ADBE Rotation") || (layer.transform ? layer.transform.rotation : null);
        var rot = rotProp ? rotProp.value : 0;
        vec = rotateVectorZ(vec, rot);
    }

    // New Anchor Point value
    var newAP;
    if (curAP.length === 2) {
        newAP = [targetX, targetY];
    } else {
        newAP = [targetX, targetY, curAP[2]];
    }

    // Update Position compensating for the anchor shift
    var isSeparated = false;
    try {
        isSeparated = posProp.dimensionsSeparated === true;
    } catch (eDim) {
        isSeparated = false;
    }

    if (isSeparated) {
        var xProp = tg.property("ADBE Position_0") || (layer.transform ? layer.transform.xPosition : null);
        var yProp = tg.property("ADBE Position_1") || (layer.transform ? layer.transform.yPosition : null);
        var zProp = layer.threeDLayer ? (tg.property("ADBE Position_2") || (layer.transform ? layer.transform.zPosition : null)) : null;

        if (xProp) {
            setPropertyValueSafe(xProp, xProp.value + vec[0], time);
        }
        if (yProp) {
            setPropertyValueSafe(yProp, yProp.value + vec[1], time);
        }
        if (zProp && layer.threeDLayer && vec.length > 2) {
            setPropertyValueSafe(zProp, zProp.value + vec[2], time);
        }
    } else {
        var curPos = posProp.value;
        var newPos;
        if (curPos.length === 2) {
            newPos = [curPos[0] + vec[0], curPos[1] + vec[1]];
        } else {
            newPos = [curPos[0] + vec[0], curPos[1] + vec[1], curPos[2] + vec[2]];
        }
        setPropertyValueSafe(posProp, newPos, time);
    }

    // Update Anchor Point
    setPropertyValueSafe(apProp, newAP, time);
}

/**
 * 9-Point Anchor Point Entrypoint
 * pos: "TL", "TC", "TR", "ML", "C", "MR", "BL", "BC", "BR"
 */
function setGodspeedAnchorPoint(pos) {
    var comp = app.project ? app.project.activeItem : null;
    if (!(comp instanceof CompItem)) {
        alert("Please select or open an active composition.");
        return;
    }

    var selectedLayers = comp.selectedLayers;
    if (!selectedLayers || selectedLayers.length === 0) {
        return;
    }

    var u = 0.5;
    var v = 0.5;

    if (pos === "TL") { u = 0.0; v = 0.0; }
    else if (pos === "TC") { u = 0.5; v = 0.0; }
    else if (pos === "TR") { u = 1.0; v = 0.0; }
    else if (pos === "ML") { u = 0.0; v = 0.5; }
    else if (pos === "C")  { u = 0.5; v = 0.5; }
    else if (pos === "MR") { u = 1.0; v = 0.5; }
    else if (pos === "BL") { u = 0.0; v = 1.0; }
    else if (pos === "BC") { u = 0.5; v = 1.0; }
    else if (pos === "BR") { u = 1.0; v = 1.0; }

    var posNames = {
        "TL": "Top Left",
        "TC": "Top Center",
        "TR": "Top Right",
        "ML": "Middle Left",
        "C":  "Center",
        "MR": "Middle Right",
        "BL": "Bottom Left",
        "BC": "Bottom Center",
        "BR": "Bottom Right"
    };

    var undoName = "Set Anchor Point to " + (posNames[pos] || pos);
    app.beginUndoGroup(undoName);

    try {
        for (var i = 0; i < selectedLayers.length; i++) {
            setSingleLayerAnchorPoint(selectedLayers[i], comp.time, u, v);
        }
    } catch (err) {
        alert("Error setting anchor point: " + err.toString());
    } finally {
        app.endUndoGroup();
    }
}


/**
 * Calculates the layer's 2D bounding box in Composition space,
 * taking into account layer bounds, scale, rotation, orientation, and parenting.
 */
function getLayerCompBounds(layer, time, comp) {
    var bbox = getLayerBoundingBox(layer, time);
    if (!bbox || !bbox.valid) {
        return null;
    }

    var tg = layer.property("ADBE Transform Group") || layer.transform;
    var apProp = tg ? (tg.property("ADBE Anchor Point") || (layer.transform ? layer.transform.anchorPoint : null)) : null;
    var ap = apProp ? apProp.value : [0, 0];

    // Four corners in layer local space
    var corners = [
        [bbox.left, bbox.top],
        [bbox.left + bbox.width, bbox.top],
        [bbox.left + bbox.width, bbox.top + bbox.height],
        [bbox.left, bbox.top + bbox.height]
    ];

    var minX = Infinity, maxX = -Infinity;
    var minY = Infinity, maxY = -Infinity;

    for (var c = 0; c < corners.length; c++) {
        var pt = corners[c];
        var delta = [pt[0] - ap[0], pt[1] - ap[1], 0];

        // Transform delta up through the layer and any parents into comp space
        var current = layer;
        var pVec = delta;
        var compOrigin = [0, 0];

        while (current) {
            var cTg = current.property("ADBE Transform Group") || current.transform;
            var sProp = cTg ? (cTg.property("ADBE Scale") || (current.transform ? current.transform.scale : null)) : null;
            var sVal = sProp ? sProp.value : [100, 100, 100];
            var sx = sVal[0] / 100;
            var sy = sVal[1] / 100;
            var sz = (sVal.length > 2 ? sVal[2] : 100) / 100;

            var v = [pVec[0] * sx, pVec[1] * sy, pVec[2] * sz];

            if (current.threeDLayer) {
                var oProp = cTg ? (cTg.property("ADBE Orientation") || (current.transform ? current.transform.orientation : null)) : null;
                var rxProp = cTg ? (cTg.property("ADBE Rotate X") || (current.transform ? current.transform.xRotation : null)) : null;
                var ryProp = cTg ? (cTg.property("ADBE Rotate Y") || (current.transform ? current.transform.yRotation : null)) : null;
                var rzProp = cTg ? (cTg.property("ADBE Rotate Z") || (current.transform ? current.transform.zRotation : null)) : null;

                var orient = oProp ? oProp.value : [0, 0, 0];
                var rx = rxProp ? rxProp.value : 0;
                var ry = ryProp ? ryProp.value : 0;
                var rz = rzProp ? rzProp.value : 0;

                v = rotateVectorX(v, orient[0]);
                v = rotateVectorY(v, orient[1]);
                v = rotateVectorZ(v, orient[2]);

                v = rotateVectorX(v, rx);
                v = rotateVectorY(v, ry);
                v = rotateVectorZ(v, rz);
            } else {
                var rotProp = cTg ? (cTg.property("ADBE Rotate Z") || cTg.property("ADBE Rotation") || (current.transform ? current.transform.rotation : null)) : null;
                var rot = rotProp ? rotProp.value : 0;
                v = rotateVectorZ(v, rot);
            }

            var posProp = cTg ? (cTg.property("ADBE Position") || (current.transform ? current.transform.position : null)) : null;
            var posVal = [0, 0];
            if (posProp) {
                if (posProp.dimensionsSeparated) {
                    var xP = cTg.property("ADBE Position_0") || current.transform.xPosition;
                    var yP = cTg.property("ADBE Position_1") || current.transform.yPosition;
                    posVal = [xP ? xP.value : 0, yP ? yP.value : 0];
                } else {
                    posVal = posProp.value;
                }
            }

            if (current.parent) {
                var parentTg = current.parent.property("ADBE Transform Group") || current.parent.transform;
                var parentApProp = parentTg ? (parentTg.property("ADBE Anchor Point") || (current.parent.transform ? current.parent.transform.anchorPoint : null)) : null;
                var parentAp = parentApProp ? parentApProp.value : [0, 0];

                pVec = [posVal[0] + v[0] - parentAp[0], posVal[1] + v[1] - parentAp[1], (v.length > 2 ? v[2] : 0)];
                current = current.parent;
            } else {
                compOrigin = [posVal[0] + v[0], posVal[1] + v[1]];
                break;
            }
        }

        if (compOrigin[0] < minX) minX = compOrigin[0];
        if (compOrigin[0] > maxX) maxX = compOrigin[0];
        if (compOrigin[1] < minY) minY = compOrigin[1];
        if (compOrigin[1] > maxY) maxY = compOrigin[1];
    }

    return {
        left: minX,
        top: minY,
        right: maxX,
        bottom: maxY,
        width: maxX - minX,
        height: maxY - minY,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2
    };
}

/**
 * Moves a layer by a vector (dx, dy) in composition space
 */
function shiftLayerInCompSpace(layer, dx, dy, time) {
    if (!layer || layer.locked) return;
    if (Math.abs(dx) < 0.0001 && Math.abs(dy) < 0.0001) return;

    var tg = layer.property("ADBE Transform Group") || layer.transform;
    var posProp = tg ? (tg.property("ADBE Position") || (layer.transform ? layer.transform.position : null)) : null;
    if (!posProp) return;

    // Convert (dx, dy) comp shift into parent coordinate space if parented
    var localDelta = [dx, dy, 0];
    if (layer.parent) {
        var current = layer.parent;
        var parentChain = [];
        while (current) {
            parentChain.push(current);
            current = current.parent;
        }

        // Apply inverse parent transformations from comp down to immediate parent
        for (var p = parentChain.length - 1; p >= 0; p--) {
            var pl = parentChain[p];
            var pTg = pl.property("ADBE Transform Group") || pl.transform;

            var rotProp = pTg ? (pTg.property("ADBE Rotate Z") || pTg.property("ADBE Rotation") || (pl.transform ? pl.transform.rotation : null)) : null;
            var rot = rotProp ? rotProp.value : 0;
            localDelta = rotateVectorZ(localDelta, -rot);

            var sProp = pTg ? (pTg.property("ADBE Scale") || (pl.transform ? pl.transform.scale : null)) : null;
            var sVal = sProp ? sProp.value : [100, 100, 100];
            var sx = sVal[0] / 100;
            var sy = sVal[1] / 100;
            if (Math.abs(sx) > 0.00001) localDelta[0] /= sx;
            if (Math.abs(sy) > 0.00001) localDelta[1] /= sy;
        }
    }

    var isSeparated = false;
    try {
        isSeparated = posProp.dimensionsSeparated === true;
    } catch (eDim) {}

    if (isSeparated) {
        var xProp = tg.property("ADBE Position_0") || (layer.transform ? layer.transform.xPosition : null);
        var yProp = tg.property("ADBE Position_1") || (layer.transform ? layer.transform.yPosition : null);
        if (xProp) setPropertyValueSafe(xProp, xProp.value + localDelta[0], time);
        if (yProp) setPropertyValueSafe(yProp, yProp.value + localDelta[1], time);
    } else {
        var curPos = posProp.value;
        if (curPos.length === 2) {
            setPropertyValueSafe(posProp, [curPos[0] + localDelta[0], curPos[1] + localDelta[1]], time);
        } else {
            setPropertyValueSafe(posProp, [curPos[0] + localDelta[0], curPos[1] + localDelta[1], curPos[2]], time);
        }
    }
}

/**
 * Alignment Entrypoint: aligns selected layers to Selection bounds or Composition
 * type: "left", "hcenter", "right", "top", "vcenter", "bottom"
 * mode: "selection" or "composition"
 */
function alignGodspeedLayers(type, mode) {
    var comp = app.project ? app.project.activeItem : null;
    if (!(comp instanceof CompItem)) {
        alert("Please select or open an active composition.");
        return;
    }

    var selectedLayers = comp.selectedLayers;
    if (!selectedLayers || selectedLayers.length === 0) {
        return;
    }

    var alignToComp = (mode === "composition") || (selectedLayers.length === 1);
    var time = comp.time;

    // Collect comp-space bounds for all selected layers
    var layerData = [];
    var overallMinX = Infinity, overallMaxX = -Infinity;
    var overallMinY = Infinity, overallMaxY = -Infinity;

    for (var i = 0; i < selectedLayers.length; i++) {
        var lyr = selectedLayers[i];
        if (lyr instanceof CameraLayer || lyr instanceof LightLayer || lyr.locked) continue;

        var b = getLayerCompBounds(lyr, time, comp);
        if (b) {
            layerData.push({ layer: lyr, bounds: b });
            if (b.left < overallMinX) overallMinX = b.left;
            if (b.right > overallMaxX) overallMaxX = b.right;
            if (b.top < overallMinY) overallMinY = b.top;
            if (b.bottom > overallMaxY) overallMaxY = b.bottom;
        }
    }

    if (layerData.length === 0) return;

    var targetX = 0, targetY = 0;
    if (alignToComp) {
        if (type === "left") targetX = 0;
        else if (type === "hcenter") targetX = comp.width / 2;
        else if (type === "right") targetX = comp.width;
        else if (type === "top") targetY = 0;
        else if (type === "vcenter") targetY = comp.height / 2;
        else if (type === "bottom") targetY = comp.height;
    } else {
        if (type === "left") targetX = overallMinX;
        else if (type === "hcenter") targetX = (overallMinX + overallMaxX) / 2;
        else if (type === "right") targetX = overallMaxX;
        else if (type === "top") targetY = overallMinY;
        else if (type === "vcenter") targetY = (overallMinY + overallMaxY) / 2;
        else if (type === "bottom") targetY = overallMaxY;
    }

    app.beginUndoGroup("Align " + type);
    try {
        for (var j = 0; j < layerData.length; j++) {
            var item = layerData[j];
            var dx = 0, dy = 0;

            if (type === "left") dx = targetX - item.bounds.left;
            else if (type === "hcenter") dx = targetX - item.bounds.centerX;
            else if (type === "right") dx = targetX - item.bounds.right;
            else if (type === "top") dy = targetY - item.bounds.top;
            else if (type === "vcenter") dy = targetY - item.bounds.centerY;
            else if (type === "bottom") dy = targetY - item.bounds.bottom;

            shiftLayerInCompSpace(item.layer, dx, dy, time);
        }
    } catch (err) {
        alert("Error aligning layers: " + err.toString());
    } finally {
        app.endUndoGroup();
    }
}

/**
 * Fit Entrypoint: scale layer(s) to match composition dimensions
 * mode: "width", "height", "comp"
 */
function fitGodspeedLayers(mode) {
    var comp = app.project ? app.project.activeItem : null;
    if (!(comp instanceof CompItem)) {
        alert("Please select or open an active composition.");
        return;
    }

    var selectedLayers = comp.selectedLayers;
    if (!selectedLayers || selectedLayers.length === 0) {
        return;
    }

    var time = comp.time;
    var compWidth = comp.width;
    var compHeight = comp.height;

    app.beginUndoGroup("Fit to " + mode);
    try {
        for (var i = 0; i < selectedLayers.length; i++) {
            var layer = selectedLayers[i];
            if (layer instanceof CameraLayer || layer instanceof LightLayer || layer.locked) continue;

            var bbox = getLayerBoundingBox(layer, time);
            if (!bbox || !bbox.valid || bbox.width <= 0 || bbox.height <= 0) continue;

            var tg = layer.property("ADBE Transform Group") || layer.transform;
            var scaleProp = tg ? (tg.property("ADBE Scale") || (layer.transform ? layer.transform.scale : null)) : null;
            if (!scaleProp) continue;

            var curScale = scaleProp.value;
            var targetScaleX = curScale[0];
            var targetScaleY = curScale[1];
            var targetScaleZ = curScale.length > 2 ? curScale[2] : 100;

            var unscaledWidth = bbox.width;
            var unscaledHeight = bbox.height;

            var scaleFactorX = (compWidth / unscaledWidth) * 100;
            var scaleFactorY = (compHeight / unscaledHeight) * 100;

            // Preserve negative flip sign if any
            var signX = curScale[0] < 0 ? -1 : 1;
            var signY = curScale[1] < 0 ? -1 : 1;

            if (mode === "width") {
                targetScaleX = scaleFactorX * signX;
                targetScaleY = scaleFactorX * signY; // uniform scale
            } else if (mode === "height") {
                targetScaleX = scaleFactorY * signX; // uniform scale
                targetScaleY = scaleFactorY * signY;
            } else if (mode === "comp") {
                targetScaleX = scaleFactorX * signX;
                targetScaleY = scaleFactorY * signY;
            }

            var newScale;
            if (curScale.length === 2) {
                newScale = [targetScaleX, targetScaleY];
            } else {
                newScale = [targetScaleX, targetScaleY, targetScaleZ];
            }

            setPropertyValueSafe(scaleProp, newScale, time);
        }
    } catch (err) {
        alert("Error fitting layer: " + err.toString());
    } finally {
        app.endUndoGroup();
    }
}


/**
 * Organize Project Panel Entrypoint:
 * Creates standard folders in the root of the project panel if they don't already exist.
 * Folders: Audios, Clips, Comps, Creatives, Footages, Icons, Images, Overlays, Solids
 */
function organizeGodspeedProject() {
    if (!app.project) {
        alert("Please open or create a project first.");
        return;
    }

    var folderNames = [
        "Audios",
        "Clips",
        "Comps",
        "Creatives",
        "Footages",
        "Icons",
        "Images",
        "Overlays",
        "Solids"
    ];

    app.beginUndoGroup("Organize Project Folders");
    try {
        var proj = app.project;

        for (var f = 0; f < folderNames.length; f++) {
            var name = folderNames[f];
            var exists = false;

            // Check if folder already exists in the root of the project panel
            for (var i = 1; i <= proj.numItems; i++) {
                var item = proj.item(i);
                if (item instanceof FolderItem && item.parentFolder === proj.rootFolder && item.name === name) {
                    exists = true;
                    break;
                }
            }

            if (!exists) {
                proj.items.addFolder(name);
            }
        }
    } catch (err) {
        alert("Error organizing project: " + err.toString());
    } finally {
        app.endUndoGroup();
    }
}

/**
 * Explode Text By Word:
 * Takes each selected text layer and replaces it with individual text layers containing
 * only that specific word (no hidden characters or phantom spaces).
 * Calculates the exact visual position and bounding box offset of each word so that
 * all words remain at the exact screen position as the original text.
 */
function explodeGodspeedTextByWord() {
    var comp = app.project ? app.project.activeItem : null;
    if (!(comp instanceof CompItem)) {
        alert("Please select or open an active composition.");
        return;
    }

    var selectedLayers = comp.selectedLayers;
    if (!selectedLayers || selectedLayers.length === 0) {
        alert("Please select at least one text layer to explode.");
        return;
    }

    // Filter for text layers
    var textLayers = [];
    for (var i = 0; i < selectedLayers.length; i++) {
        var lyr = selectedLayers[i];
        if (lyr instanceof TextLayer) {
            textLayers.push(lyr);
        }
    }

    if (textLayers.length === 0) {
        alert("No text layers selected. Please select a text layer.");
        return;
    }

    app.beginUndoGroup("Explode Text by Word");
    try {
        var createdLayers = [];
        var time = comp.time;

        for (var t = 0; t < textLayers.length; t++) {
            var origLayer = textLayers[t];
            var sourceTextProp = origLayer.property("ADBE Text Properties").property("ADBE Text Document");
            var textDoc = sourceTextProp.value;
            var fullText = textDoc.text;

            // Find all word tokens with their start and end character indices
            var wordRegex = /\S+/g;
            var match;
            var words = [];
            while ((match = wordRegex.exec(fullText)) !== null) {
                words.push({
                    text: match[0],
                    start: match.index,
                    end: match.index + match[0].length
                });
            }

            if (words.length <= 1) {
                // If 0 or only 1 word, nothing to explode
                continue;
            }

            // Deselect original layer
            origLayer.selected = false;

            // Measure each word's exact relative offset within the sentence
            // We use a temporary clone to accurately measure sub-strings using native AE layout
            var measurer = origLayer.duplicate();
            measurer.enabled = false;
            var measurerTextProp = measurer.property("ADBE Text Properties").property("ADBE Text Document");

            // Base position & anchor of original layer
            var origTg = origLayer.property("ADBE Transform Group") || origLayer.transform;
            var origPosProp = origTg ? (origTg.property("ADBE Position") || origLayer.transform.position) : null;
            var origPos = origPosProp ? origPosProp.value : [0, 0];
            var origApProp = origTg ? (origTg.property("ADBE Anchor Point") || origLayer.transform.anchorPoint) : null;
            var origAp = origApProp ? origApProp.value : [0, 0];

            // Scale & Rotation
            var origScaleProp = origTg ? (origTg.property("ADBE Scale") || origLayer.transform.scale) : null;
            var origScale = origScaleProp ? origScaleProp.value : [100, 100, 100];
            var sx = origScale[0] / 100;
            var sy = origScale[1] / 100;

            var origRotProp = origTg ? (origTg.property("ADBE Rotate Z") || origTg.property("ADBE Rotation") || origLayer.transform.rotation) : null;
            var rot = origRotProp ? origRotProp.value : 0;

            var wordOffsets = [];

            for (var m = 0; m < words.length; m++) {
                var wInfo = words[m];
                
                // 1. Text up to end of this word
                var subLeading = fullText.substring(0, wInfo.end);
                var docLeading = measurerTextProp.value;
                docLeading.text = subLeading;
                measurerTextProp.setValue(docLeading);
                var rectLeading = measurer.sourceRectAtTime(time, false);

                // 2. Exact word only
                var docWord = measurerTextProp.value;
                docWord.text = wInfo.text;
                measurerTextProp.setValue(docWord);
                var rectWord = measurer.sourceRectAtTime(time, false);

                // Word's visual top-left in the original text layout is at:
                // X = (rectLeading.left + rectLeading.width) - rectWord.width
                // Y = rectLeading.top
                var wordLocalLeft = (rectLeading.left + rectLeading.width) - rectWord.width;
                var wordLocalTop = rectLeading.top;

                // When this word layer has only its text, its own sourceRect will have (rectWord.left, rectWord.top).
                // To keep the word glyphs in the exact same spot relative to anchor point:
                // delta = (wordLocalLeft - rectWord.left, wordLocalTop - rectWord.top)
                var deltaLocal = [wordLocalLeft - rectWord.left, wordLocalTop - rectWord.top, 0];

                // Scale delta
                var scaledDelta = [deltaLocal[0] * sx, deltaLocal[1] * sy, 0];

                // Rotate delta
                var rotDelta = rotateVectorZ(scaledDelta, rot);

                wordOffsets.push({
                    dx: rotDelta[0],
                    dy: rotDelta[1]
                });
            }

            // Remove the measurement helper layer
            measurer.remove();

            // Now create each clean word layer
            for (var w = 0; w < words.length; w++) {
                var wordItem = words[w];
                var dup = origLayer.duplicate();
                dup.name = wordItem.text;

                // Position layer in stack directly above previous or original
                if (w === 0) {
                    dup.moveBefore(origLayer);
                } else {
                    dup.moveBefore(createdLayers[createdLayers.length - 1]);
                }

                // Set clean text (ONLY the word itself, no spaces, no hidden text)
                var dupDocProp = dup.property("ADBE Text Properties").property("ADBE Text Document");
                var dupDoc = dupDocProp.value;
                dupDoc.text = wordItem.text;
                dupDocProp.setValue(dupDoc);

                // Remove any text animators if present
                try {
                    var animators = dup.property("ADBE Text Properties").property("ADBE Text Animators");
                    if (animators) {
                        for (var a = animators.numProperties; a >= 1; a--) {
                            if (animators.property(a).name === "Explode Word Mask") {
                                animators.property(a).remove();
                            }
                        }
                    }
                } catch (eClean) {}

                // Offset the word's position so it aligns with its position in the original sentence
                var offset = wordOffsets[w];
                var dupTg = dup.property("ADBE Transform Group") || dup.transform;
                var dupPosProp = dupTg ? (dupTg.property("ADBE Position") || dup.transform.position) : null;

                if (dupPosProp) {
                    var isSep = false;
                    try { isSep = dupPosProp.dimensionsSeparated === true; } catch (eD) {}

                    if (isSep) {
                        var xProp = dupTg.property("ADBE Position_0") || dup.transform.xPosition;
                        var yProp = dupTg.property("ADBE Position_1") || dup.transform.yPosition;
                        if (xProp) setPropertyValueSafe(xProp, xProp.value + offset.dx, time);
                        if (yProp) setPropertyValueSafe(yProp, yProp.value + offset.dy, time);
                    } else {
                        var curP = dupPosProp.value;
                        if (curP.length === 2) {
                            setPropertyValueSafe(dupPosProp, [curP[0] + offset.dx, curP[1] + offset.dy], time);
                        } else {
                            setPropertyValueSafe(dupPosProp, [curP[0] + offset.dx, curP[1] + offset.dy, curP[2]], time);
                        }
                    }
                }

                dup.selected = true;
                createdLayers.push(dup);
            }

            // Disable original layer
            origLayer.enabled = false;
        }

        // Keep all exploded layers selected
        if (createdLayers.length > 0) {
            for (var c = 0; c < createdLayers.length; c++) {
                createdLayers[c].selected = true;
            }
        }
    } catch (err) {
        alert("Error exploding text: " + err.toString());
    } finally {
        app.endUndoGroup();
    }
}

/* ------------------------------------------------------------------ */
/* Background: Fractal Dots                                            */
/* ------------------------------------------------------------------ */

/** Finds an effect parameter by match name, then by display name. */
function godspeedFindEffectProp(effect, matchName, displayName) {
    var prop = null;
    if (matchName) {
        try { prop = effect.property(matchName); } catch (e1) {}
    }
    if (!prop && displayName) {
        try { prop = effect.property(displayName); } catch (e2) {}
    }
    return prop;
}

/** Sets an effect parameter value; missing parameters are skipped silently. */
function godspeedSetEffectProp(effect, matchName, displayName, value) {
    var prop = godspeedFindEffectProp(effect, matchName, displayName);
    if (!prop) return false;
    try {
        prop.setValue(value);
        return true;
    } catch (e) {
        return false;
    }
}

/** Adds the first effect from a list of candidate names this AE can add. */
function godspeedAddEffect(layer, candidates) {
    var parade = layer.property("ADBE Effect Parade");
    for (var i = 0; i < candidates.length; i++) {
        try {
            if (parade.canAddProperty(candidates[i])) {
                return parade.addProperty(candidates[i]);
            }
        } catch (e) {}
    }
    return null;
}

/** Adds a Fill effect with the given RGB color. */
function godspeedAddFill(layer, rgb) {
    var fill = godspeedAddEffect(layer, ["ADBE Fill", "Fill"]);
    if (fill) {
        var color = godspeedFindEffectProp(fill, "ADBE Fill-0002", "Color");
        if (color) {
            try { color.setValue([rgb[0], rgb[1], rgb[2], 1]); }
            catch (e) { try { color.setValue(rgb); } catch (e2) {} }
        }
    }
    return fill;
}

/** Returns the first effect on a layer with the given match name (fresh reference). */
function godspeedGetEffect(layer, matchName) {
    var parade = layer.property("ADBE Effect Parade");
    for (var i = 1; i <= parade.numProperties; i++) {
        if (parade.property(i).matchName === matchName) return parade.property(i);
    }
    return null;
}

/** Adds a property to a comp's Essential Graphics; records the name on failure. */
function godspeedExpose(prop, comp, name, failed) {
    try {
        if (prop && prop.canAddToMotionGraphicsTemplate(comp) &&
            prop.addToMotionGraphicsTemplateAs(comp, name)) {
            return true;
        }
    } catch (e) {}
    failed.push(name);
    return false;
}

/** Returns base, or "base 2", "base 3"... so each Fractal Dots set has unique comp names. */
function godspeedUniqueSuffix(bases) {
    var taken = {};
    for (var i = 1; i <= app.project.numItems; i++) taken[app.project.item(i).name] = true;
    for (var n = 1; n < 1000; n++) {
        var suffix = n === 1 ? "" : " " + n;
        var free = true;
        for (var b = 0; b < bases.length; b++) if (taken[bases[b] + suffix]) free = false;
        if (free) return suffix;
    }
    return " " + new Date().getTime();
}

/** Adds a named Slider Control with a default value. */
function godspeedAddSlider(layer, name, value) {
    var slider = godspeedAddEffect(layer, ["ADBE Slider Control"]);
    if (slider) {
        slider.name = name;
        slider.property(1).setValue(value);
    }
    return slider;
}

/** Returns the root-level "Comps" folder if the project has one, else the root folder. */
function godspeedGetCompsFolder() {
    var proj = app.project;
    for (var i = 1; i <= proj.numItems; i++) {
        var item = proj.item(i);
        if (item instanceof FolderItem && item.parentFolder === proj.rootFolder && item.name === "Comps") {
            return item;
        }
    }
    return proj.rootFolder;
}

/**
 * Fractal Dots:
 * Builds a dotted background comp sized to the active comp and timed to the
 * selected layers (or the whole comp when nothing is selected), and places it
 * directly above the topmost selected layer.
 *
 *   FRACTAL DOTS (comp)
 *     DOTS      precomp layer  -> Fill (dot color) + CC Ball Action
 *     BG COLOR  solid          -> Fill (background color)
 *   DOTS NOISE (precomp)
 *     NOISE     black solid    -> Fractal Noise + Unmult
 */
function createGodspeedFractalDots(silent) {
    var comp = app.project ? app.project.activeItem : null;
    if (!(comp instanceof CompItem)) {
        alert("Please select or open an active composition.");
        return;
    }

    var DOT_COLOR = [0.0, 0.2, 1.0];   // blue dots
    var BG_COLOR = [1.0, 1.0, 1.0];    // white background
    var warnings = [];

    app.beginUndoGroup("Create Fractal Dots Background");
    try {
        var selectedLayers = comp.selectedLayers;
        var hasSelection = selectedLayers && selectedLayers.length > 0;
        var startTime = 0;
        var endTime = comp.duration;
        var topmostLayer = null;

        if (hasSelection) {
            topmostLayer = selectedLayers[0];
            startTime = selectedLayers[0].inPoint;
            endTime = selectedLayers[0].outPoint;
            for (var i = 1; i < selectedLayers.length; i++) {
                var l = selectedLayers[i];
                if (l.inPoint < startTime) startTime = l.inPoint;
                if (l.outPoint > endTime) endTime = l.outPoint;
                if (l.index < topmostLayer.index) topmostLayer = l;
            }
        }

        var duration = endTime - startTime;
        if (duration <= 0) duration = comp.frameDuration;

        var w = comp.width;
        var h = comp.height;
        var par = comp.pixelAspect;
        var fps = comp.frameRate;
        var folder = godspeedGetCompsFolder();
        var suffix = godspeedUniqueSuffix(["FRACTAL DOTS", "DOTS NOISE"]);
        var MAIN_NAME = "FRACTAL DOTS" + suffix;
        var NOISE_NAME = "DOTS NOISE" + suffix;
        // Noise controls live on the DOTS layer of the main comp
        var CTRL = 'comp("' + MAIN_NAME + '").layer("DOTS").effect';

        // --- DOTS NOISE precomp: black solid with Fractal Noise + Unmult ---
        var noiseComp = app.project.items.addComp(NOISE_NAME, w, h, par, duration, fps);
        noiseComp.parentFolder = folder;

        var noiseLayer = noiseComp.layers.addSolid([0, 0, 0], "NOISE", w, h, par, duration);
        noiseLayer.name = "NOISE";

        var fractal = godspeedAddEffect(noiseLayer, ["ADBE Fractal Noise", "Fractal Noise"]);
        if (fractal) {
            godspeedSetEffectProp(fractal, "ADBE Fractal Noise-0001", "Fractal Type", 1);  // Basic
            godspeedSetEffectProp(fractal, "ADBE Fractal Noise-0002", "Noise Type", 1);    // Block
            godspeedSetEffectProp(fractal, "ADBE Fractal Noise-0003", "Invert", 0);
            godspeedSetEffectProp(fractal, "ADBE Fractal Noise-0004", "Contrast", 500);
            godspeedSetEffectProp(fractal, "ADBE Fractal Noise-0005", "Brightness", 4);
            godspeedSetEffectProp(fractal, "ADBE Fractal Noise-0006", "Overflow", 4);      // Allow HDR Results
            // Transform
            godspeedSetEffectProp(fractal, null, "Rotation", 0);
            godspeedSetEffectProp(fractal, null, "Uniform Scaling", 1);
            godspeedSetEffectProp(fractal, null, "Scale", 500);
            godspeedSetEffectProp(fractal, null, "Offset Turbulence", [w / 2, h / 2]);
            godspeedSetEffectProp(fractal, null, "Perspective Offset", 0);
            godspeedSetEffectProp(fractal, null, "Complexity", 5);
            godspeedSetEffectProp(fractal, null, "Opacity", 100);
            var evolution = godspeedFindEffectProp(fractal, null, "Evolution");
            if (evolution && evolution.canSetExpression) {
                evolution.expression = 'time*' + CTRL + '("Evolution Speed")(1)';
            }
        } else {
            warnings.push("Fractal Noise");
        }

        // Built-in AE Unmult (Plug-ins/Effects/Unmult.plugin). Menu: Black|White
        var unmult = godspeedAddEffect(noiseLayer, ["ADBE Unmult", "Unmult"]);
        if (unmult) {
            godspeedSetEffectProp(unmult, null, "Background Color", 2);  // White
            if (!godspeedSetEffectProp(unmult, null, "White Level", 255)) {
                godspeedSetEffectProp(unmult, null, "White Level", 1);
            }
            // Softness is stored 0-1 and displayed x255, so 1 shows as 255
            godspeedSetEffectProp(unmult, null, "Softness", 1);
            godspeedSetEffectProp(unmult, null, "Remove Color Matting", 1);
            godspeedSetEffectProp(unmult, null, "Clip HDR Results", 1);
        } else {
            warnings.push("Unmult");
        }

        var failed = [];

        // --- FRACTAL DOTS main comp ---
        var bgComp = app.project.items.addComp(MAIN_NAME, w, h, par, duration, fps);
        bgComp.parentFolder = folder;

        var bgSolid = bgComp.layers.addSolid([1, 1, 1], "BG COLOR", w, h, par, duration);
        bgSolid.name = "BG COLOR";
        godspeedAddFill(bgSolid, BG_COLOR);

        var dotsLayer = bgComp.layers.add(noiseComp, duration);
        dotsLayer.name = "DOTS";
        godspeedAddFill(dotsLayer, DOT_COLOR);

        var ball = godspeedAddEffect(dotsLayer, ["CC Ball Action"]);
        if (ball) {
            godspeedSetEffectProp(ball, null, "Grid Spacing", 20);
            godspeedSetEffectProp(ball, null, "Ball Size", 30);
            godspeedSetEffectProp(ball, null, "Shading", -75);
            godspeedSetEffectProp(ball, null, "Scatter", 0);
            godspeedSetEffectProp(ball, null, "Displace", 0);
            godspeedSetEffectProp(ball, null, "Twist Angle", 0);
            godspeedSetEffectProp(ball, null, "Rotation", 0);
        } else {
            warnings.push("CC Ball Action");
        }

        // Noise controls (read by expressions inside the noise precomp)
        godspeedAddSlider(dotsLayer, "Noise Scale", 500);
        godspeedAddSlider(dotsLayer, "Noise Contrast", 500);
        godspeedAddSlider(dotsLayer, "Noise Brightness", 4);
        godspeedAddSlider(dotsLayer, "Evolution Speed", 150);

        var fnFx = godspeedGetEffect(noiseLayer, "ADBE Fractal Noise");
        if (fnFx) {
            var links = [["ADBE Fractal Noise-0010", "Noise Scale"],
                         ["ADBE Fractal Noise-0004", "Noise Contrast"],
                         ["ADBE Fractal Noise-0005", "Noise Brightness"]];
            for (var k = 0; k < links.length; k++) {
                var target = fnFx.property(links[k][0]);
                if (target && target.canSetExpression) {
                    target.expression = CTRL + '("' + links[k][1] + '")(1)';
                }
            }
        }

        // --- Essential Properties of FRACTAL DOTS (shown in the Properties panel) ---
        bgComp.motionGraphicsTemplateName = MAIN_NAME;
        var bgFill = godspeedGetEffect(bgSolid, "ADBE Fill");
        var dotsFill = godspeedGetEffect(dotsLayer, "ADBE Fill");
        var ballFx = godspeedGetEffect(dotsLayer, "CC Ball Action");
        var fxParade = dotsLayer.property("ADBE Effect Parade");
        function slider(name) {
            var fx = fxParade.property(name);
            return fx ? fx.property(1) : null;
        }
        // Listed in panel order; AE shows them on the layer last-added first, so add in reverse
        var controls = [
            ["BG Color", bgFill ? bgFill.property("ADBE Fill-0002") : null],
            ["Dots Color", dotsFill ? dotsFill.property("ADBE Fill-0002") : null],
            ["Dots Opacity", dotsLayer.property("ADBE Transform Group").property("ADBE Opacity")],
            ["Grid Spacing", ballFx ? godspeedFindEffectProp(ballFx, null, "Grid Spacing") : null],
            ["Ball Size", ballFx ? godspeedFindEffectProp(ballFx, null, "Ball Size") : null],
            ["Noise Scale", slider("Noise Scale")],
            ["Noise Contrast", slider("Noise Contrast")],
            ["Noise Brightness", slider("Noise Brightness")],
            ["Evolution Speed", slider("Evolution Speed")]
        ];
        for (var q = controls.length - 1; q >= 0; q--) {
            godspeedExpose(controls[q][1], bgComp, controls[q][0], failed);
        }
        if (failed.length > 0) {
            warnings.push("Properties panel: " + failed.join(", "));
        }

        // --- Place FRACTAL DOTS in the active comp ---
        var placed = comp.layers.add(bgComp, duration);
        placed.name = MAIN_NAME;
        placed.startTime = startTime;
        placed.inPoint = startTime;
        placed.outPoint = startTime + duration;
        if (hasSelection && topmostLayer) {
            placed.moveBefore(topmostLayer);
        }

        for (var s = comp.selectedLayers.length - 1; s >= 0; s--) {
            comp.selectedLayers[s].selected = false;
        }
        placed.selected = true;
    } catch (e) {
        warnings.push("Error: " + e.toString() + " (line " + e.line + ")");
        if (!silent) alert("Error creating Fractal Dots: " + e.toString());
    } finally {
        app.endUndoGroup();
    }

    if (silent) return warnings.join("\n");
    if (warnings.length > 0) {
        alert("Fractal Dots was created, but these could not be added:\n" + warnings.join("\n"));
    }
}
