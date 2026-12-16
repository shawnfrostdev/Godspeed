(function () {
    var csInterface = new CSInterface();
    var alignMode = "selection"; // "selection" (S) or "composition" (C)

    function triggerCreate(layerType) {
        csInterface.evalScript('createGodspeedLayer("' + layerType + '")');
    }

    function triggerAnchorPoint(pos) {
        csInterface.evalScript('setGodspeedAnchorPoint("' + pos + '")');
    }

    function triggerOrganize() {
        csInterface.evalScript('organizeGodspeedProject()');
    }

    function triggerAlign(type) {
        csInterface.evalScript('alignGodspeedLayers("' + type + '", "' + alignMode + '")');
    }

    function triggerFit(mode) {
        csInterface.evalScript('fitGodspeedLayers("' + mode + '")');
    }

    // Layer creation buttons
    var layerButtons = [
        { id: 'btn-null', type: 'Null' },
        { id: 'btn-adjustment', type: 'Adjustment' },
        { id: 'btn-solid', type: 'Solid' },
        { id: 'btn-shape', type: 'Shape' },
        { id: 'btn-text', type: 'Text' },
        { id: 'btn-camera', type: 'Camera' }
    ];

    layerButtons.forEach(function (item) {
        var el = document.getElementById(item.id);
        if (el) {
            el.addEventListener('click', function () {
                triggerCreate(item.type);
            });
        }
    });

    // Anchor Point 9-position buttons
    var anchorButtons = [
        { id: 'btn-ap-tl', pos: 'TL' },
        { id: 'btn-ap-tc', pos: 'TC' },
        { id: 'btn-ap-tr', pos: 'TR' },
        { id: 'btn-ap-ml', pos: 'ML' },
        { id: 'btn-ap-c',  pos: 'C'  },
        { id: 'btn-ap-mr', pos: 'MR' },
        { id: 'btn-ap-bl', pos: 'BL' },
        { id: 'btn-ap-bc', pos: 'BC' },
        { id: 'btn-ap-br', pos: 'BR' }
    ];

    anchorButtons.forEach(function (item) {
        var el = document.getElementById(item.id);
        if (el) {
            el.addEventListener('click', function () {
                triggerAnchorPoint(item.pos);
            });
        }
    });

    // Organize Button
    var organizeBtn = document.getElementById('btn-organize');
    if (organizeBtn) {
        organizeBtn.addEventListener('click', function () {
            triggerOrganize();
        });
    }

    // Text Exploder Button
    var explodeTextBtn = document.getElementById('btn-explode-text');
    if (explodeTextBtn) {
        explodeTextBtn.addEventListener('click', function () {
            csInterface.evalScript('explodeGodspeedTextByWord()');
        });
    }

    // Fractal Dots Background Button
    var fractalDotsBtn = document.getElementById('btn-fractal-dots');
    if (fractalDotsBtn) {
        fractalDotsBtn.addEventListener('click', function () {
            csInterface.evalScript('createGodspeedFractalDots()');
        });
    }

    // Tab Toggle Bar
    var tabButtons = document.querySelectorAll('.tab-toggle-btn');
    tabButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            var targetTabId = this.getAttribute('data-tab');
            
            // Switch active tab button
            tabButtons.forEach(function (b) { b.classList.remove('active'); });
            this.classList.add('active');

            // Switch active content panel
            var tabPanels = document.querySelectorAll('.tab-content');
            tabPanels.forEach(function (panel) { panel.classList.remove('active'); });
            var targetPanel = document.getElementById(targetTabId);
            if (targetPanel) {
                targetPanel.classList.add('active');
            }
        });
    });

    // Alignment buttons
    var alignButtons = [
        { id: 'btn-align-left', type: 'left' },
        { id: 'btn-align-hcenter', type: 'hcenter' },
        { id: 'btn-align-right', type: 'right' },
        { id: 'btn-align-top', type: 'top' },
        { id: 'btn-align-vcenter', type: 'vcenter' },
        { id: 'btn-align-bottom', type: 'bottom' }
    ];

    alignButtons.forEach(function (item) {
        var el = document.getElementById(item.id);
        if (el) {
            el.addEventListener('click', function () {
                triggerAlign(item.type);
            });
        }
    });

    // Selection / Composition Toggle (S / C)
    var modeBtn = document.getElementById('btn-align-mode');
    var modeLabel = document.getElementById('align-mode-label');
    if (modeBtn && modeLabel) {
        modeBtn.addEventListener('click', function () {
            if (alignMode === "selection") {
                alignMode = "composition";
                modeLabel.textContent = "C";
                modeBtn.classList.add('mode-comp');
                modeBtn.title = "Align to Composition (Click to switch to Selection)";
            } else {
                alignMode = "selection";
                modeLabel.textContent = "S";
                modeBtn.classList.remove('mode-comp');
                modeBtn.title = "Align to Selection (Click to switch to Composition)";
            }
        });
    }

    // Fit buttons
    var fitButtons = [
        { id: 'btn-fit-width', mode: 'width' },
        { id: 'btn-fit-height', mode: 'height' },
        { id: 'btn-fit-comp', mode: 'comp' }
    ];

    fitButtons.forEach(function (item) {
        var el = document.getElementById(item.id);
        if (el) {
            el.addEventListener('click', function () {
                triggerFit(item.mode);
            });
        }
    });
})();
