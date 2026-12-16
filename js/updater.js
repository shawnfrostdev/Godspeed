/**
 * Godspeed updater
 *
 * On panel load, compares this extension's version (CSXS/manifest.xml) with
 * the latest GitHub release of REPO. If the release is newer, shows a modal
 * that downloads the release zip, replaces the extension's files and asks
 * for an After Effects restart.
 *
 * Releases are made with scripts/release.sh, which attaches Godspeed-<v>.zip.
 */
(function () {
    var REPO = "shawnfrostdev/Godspeed";
    // The release list (not /releases/latest) so beta pre-releases count too
    var API_RELEASES = "https://api.github.com/repos/" + REPO + "/releases?per_page=20";

    var hasNode = typeof require === "function";
    var fs = hasNode ? require("fs") : null;
    var path = hasNode ? require("path") : null;
    var os = hasNode ? require("os") : null;
    var https = hasNode ? require("https") : null;
    var childProcess = hasNode ? require("child_process") : null;

    function extensionDir() {
        var p = decodeURIComponent(window.location.pathname);
        if (/^\/[A-Za-z]:\//.test(p)) p = p.slice(1); // Windows: /C:/...
        return path.dirname(p);
    }

    function localVersion() {
        var xml = fs.readFileSync(path.join(extensionDir(), "CSXS", "manifest.xml"), "utf8");
        var m = xml.match(/ExtensionBundleVersion="([^"]+)"/);
        return m ? m[1] : "0.0.0";
    }

    /** "v0.2.0-beta" -> "0.2.0" */
    function cleanVersion(v) {
        return String(v).replace(/^v/, "").split("-")[0];
    }

    /** "v0.2.0-beta" -> "0.2.0 Beta" */
    function displayVersion(v) {
        var parts = String(v).replace(/^v/, "").split("-");
        var label = parts[1] ? " " + parts[1].charAt(0).toUpperCase() + parts[1].slice(1) : "";
        return parts[0] + label;
    }

    /** Returns >0 if a is newer than b. Accepts "1.2.3", "v1.2.3" or "v1.2.3-beta". */
    function compareVersions(a, b) {
        var pa = cleanVersion(a).split(".");
        var pb = cleanVersion(b).split(".");
        for (var i = 0; i < Math.max(pa.length, pb.length); i++) {
            var d = (parseInt(pa[i], 10) || 0) - (parseInt(pb[i], 10) || 0);
            if (d !== 0) return d;
        }
        return 0;
    }

    function request(url, onResponse, onError, redirects) {
        redirects = redirects || 0;
        https.get(url, { headers: { "User-Agent": "Godspeed-Updater", "Accept": "*/*" } }, function (res) {
            if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 5) {
                res.resume();
                request(res.headers.location, onResponse, onError, redirects + 1);
            } else if (res.statusCode !== 200) {
                res.resume();
                onError(new Error("HTTP " + res.statusCode + " for " + url));
            } else {
                onResponse(res);
            }
        }).on("error", onError);
    }

    function getJSON(url, done, fail) {
        request(url, function (res) {
            var body = "";
            res.setEncoding("utf8");
            res.on("data", function (c) { body += c; });
            res.on("end", function () {
                try { done(JSON.parse(body)); } catch (e) { fail(e); }
            });
        }, fail);
    }

    function download(url, dest, done, fail) {
        request(url, function (res) {
            var file = fs.createWriteStream(dest);
            res.pipe(file);
            file.on("finish", function () { file.close(done); });
            file.on("error", fail);
        }, fail);
    }

    function unzip(zip, dest, done, fail) {
        var cmd = process.platform === "win32"
            ? 'powershell -NoProfile -Command "Expand-Archive -LiteralPath \'' + zip + '\' -DestinationPath \'' + dest + '\' -Force"'
            : 'ditto -x -k "' + zip + '" "' + dest + '"';
        childProcess.exec(cmd, function (err) { err ? fail(err) : done(); });
    }

    /** Finds the folder holding CSXS/manifest.xml inside an unzipped release. */
    function findExtensionRoot(dir, depth) {
        if (fs.existsSync(path.join(dir, "CSXS", "manifest.xml"))) return dir;
        if (depth > 2) return null;
        var entries = fs.readdirSync(dir);
        for (var i = 0; i < entries.length; i++) {
            var sub = path.join(dir, entries[i]);
            if (entries[i] !== "__MACOSX" && fs.statSync(sub).isDirectory()) {
                var found = findExtensionRoot(sub, depth + 1);
                if (found) return found;
            }
        }
        return null;
    }

    function copyDir(src, dest) {
        if (!fs.existsSync(dest)) fs.mkdirSync(dest);
        fs.readdirSync(src).forEach(function (name) {
            var s = path.join(src, name);
            var d = path.join(dest, name);
            if (fs.statSync(s).isDirectory()) copyDir(s, d);
            else fs.writeFileSync(d, fs.readFileSync(s));
        });
    }

    function pickAsset(release) {
        var assets = release.assets || [];
        for (var i = 0; i < assets.length; i++) {
            if (/\.zip$/i.test(assets[i].name)) return assets[i].browser_download_url;
        }
        return release.zipball_url; // fallback: GitHub's source zip
    }

    function install(release, onProgress, done, fail) {
        var work = path.join(os.tmpdir(), "godspeed-update-" + Date.now());
        var zip = path.join(work, "update.zip");
        var out = path.join(work, "unzipped");
        try {
            fs.mkdirSync(work);
            fs.mkdirSync(out);
        } catch (e) { return fail(e); }

        onProgress("Downloading " + displayVersion(release.tag_name) + "…");
        download(pickAsset(release), zip, function () {
            onProgress("Installing…");
            unzip(zip, out, function () {
                try {
                    var root = findExtensionRoot(out, 0);
                    if (!root) throw new Error("The release zip has no CSXS/manifest.xml.");
                    var target = extensionDir();
                    copyDir(target, path.join(work, "backup")); // kept in temp in case of trouble
                    copyDir(root, target);
                    done();
                } catch (e) { fail(e); }
            }, fail);
        }, fail);
    }

    // ---------------------------------------------------------------- UI

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text) n.textContent = text;
        return n;
    }

    function openURL(url) {
        if (hasNode) {
            var cmd = process.platform === "win32" ? 'start "" "' + url + '"' : 'open "' + url + '"';
            childProcess.exec(cmd);
        } else {
            window.open(url);
        }
    }

    function showModal(current, release) {
        var isDevCopy = fs.existsSync(path.join(extensionDir(), ".git"));

        var overlay = el("div", "update-overlay");
        var card = el("div", "update-card");
        card.setAttribute("role", "dialog");
        card.setAttribute("aria-modal", "true");
        card.setAttribute("aria-labelledby", "update-title");

        var title = el("div", "update-title", "Update available");
        title.id = "update-title";
        var versions = el("div", "update-versions", current + " → " + displayVersion(release.tag_name));
        var notes = el("div", "update-notes", (release.body || "").trim() || "Bug fixes and improvements.");
        var status = el("div", "update-status");
        var actions = el("div", "update-actions");
        var later = el("button", "update-btn update-btn-secondary", "Later");
        var update = el("button", "update-btn update-btn-primary", isDevCopy ? "Open Release" : "Update");

        actions.appendChild(later);
        actions.appendChild(update);
        card.appendChild(title);
        card.appendChild(versions);
        card.appendChild(notes);
        card.appendChild(status);
        card.appendChild(actions);
        overlay.appendChild(card);
        document.body.appendChild(overlay);
        requestAnimationFrame(function () { overlay.classList.add("open"); });
        update.focus();

        function close() {
            overlay.classList.remove("open");
            setTimeout(function () { overlay.remove(); }, 150);
        }

        later.addEventListener("click", close);
        overlay.addEventListener("keydown", function (e) {
            if (e.key === "Escape" && !later.disabled) close();
        });

        update.addEventListener("click", function () {
            if (isDevCopy) {
                // Never overwrite a git working copy; just show the release.
                openURL(release.html_url);
                return close();
            }
            update.disabled = true;
            later.disabled = true;
            status.textContent = "";
            install(release, function (msg) {
                status.textContent = msg;
            }, function () {
                title.textContent = "Update installed";
                notes.textContent = "Restart After Effects to finish updating to " + displayVersion(release.tag_name) + ".";
                status.textContent = "";
                later.remove();
                update.textContent = "OK";
                update.disabled = false;
                update.onclick = close;
                update.focus();
            }, function (err) {
                status.textContent = "Update failed: " + err.message;
                update.textContent = "Download Manually";
                update.disabled = false;
                later.disabled = false;
                update.onclick = function () { openURL(release.html_url); close(); };
            });
        });
    }

    function check() {
        if (!hasNode) return;
        var current;
        try { current = localVersion(); } catch (e) { return; }
        getJSON(API_RELEASES, function (releases) {
            var newest = null;
            for (var i = 0; i < (releases || []).length; i++) {
                var r = releases[i];
                if (r.draft || !r.tag_name) continue;
                if (!newest || compareVersions(r.tag_name, newest.tag_name) > 0) newest = r;
            }
            if (newest && compareVersions(newest.tag_name, current) > 0) {
                showModal(current, newest);
            }
        }, function () { /* offline or no releases yet: stay quiet */ });
    }

    // Exposed for testing
    window.GodspeedUpdater = {
        check: check,
        compareVersions: compareVersions,
        displayVersion: displayVersion,
        localVersion: localVersion,
        install: install,
        showModal: showModal
    };

    if (document.readyState === "complete") check();
    else window.addEventListener("load", check);
})();
