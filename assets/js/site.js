/* ==========================================================================
   devnest.sk
   Plain ES2019, no framework and no build step. A handful of small jobs:
   the appearance switch, the header, the apps menu, the manual's sidebar and
   its "On this page", the scroll reveals, the numbers that count up, the
   pointer parallax on the home stage, the drift of a figure as it goes by,
   where the folders land in a drop scene, and the store links on a Mac.
   ========================================================================== */

(function () {
    "use strict";

    var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

    function each(list, fn) { Array.prototype.forEach.call(list, fn); }

    /* ----------------------------------------------------------------------
       Helpers the jobs below share
       ---------------------------------------------------------------------- */

    /* Runs fn now, and again at most once per frame while the page scrolls.
       With withResize it also runs when the window changes size. */
    function onScroll(fn, withResize) {
        var queued = false;
        window.addEventListener("scroll", function () {
            if (queued) return;
            queued = true;
            window.requestAnimationFrame(function () {
                queued = false;
                fn();
            });
        }, { passive: true });
        if (withResize) window.addEventListener("resize", fn);
        fn();
    }

    /* Calls fn(element) once for each element, the first time it comes into
       view. The caller checks that IntersectionObserver exists. */
    function onFirstSight(items, options, fn) {
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (!entry.isIntersecting) return;
                observer.unobserve(entry.target);
                fn(entry.target);
            });
        }, options);
        each(items, function (el) { observer.observe(el); });
    }

    /* Opens or closes a menu, a sheet or a list: the class is for the CSS,
       and aria-expanded tells a screen reader what the button did. */
    function setOpen(box, button, state) {
        box.classList.toggle("is-open", state);
        button.setAttribute("aria-expanded", state ? "true" : "false");
    }

    /* The visitor's device: "iphone", "ipad", "mac", or "" for anything else.
       The names are the same as the data-device names in the markup. An
       Android phone counts as an iPhone and an Android tablet as an iPad,
       because those are the closest screens.

       An iPad in desktop mode says it is a Mac. It has a touch screen, and a
       Mac does not, so maxTouchPoints tells them apart. */
    function visitorDevice() {
        var agent = navigator.userAgent;
        if (/iPhone|iPod/.test(agent)) return "iphone";
        if (/iPad/.test(agent)) return "ipad";
        if (/Android/.test(agent)) return /Mobile/.test(agent) ? "iphone" : "ipad";
        if (/Mac/.test(navigator.platform)) return navigator.maxTouchPoints < 2 ? "mac" : "ipad";
        return "";
    }

    /* Calls write(element, box, viewportHeight) for every element of the
       selector that is on screen or near it, as the page scrolls. Both kinds
       of drift at the end of this file are built on it. */
    function driftEach(selector, write) {
        var items = document.querySelectorAll(selector);
        if (!items.length || reduced) return;

        onScroll(function () {
            var height = window.innerHeight;
            each(items, function (el) {
                var box = el.getBoundingClientRect();
                if (box.bottom < -200 || box.top > height + 200) return;
                write(el, box, height);
            });
        }, true);
    }

    /* ----------------------------------------------------------------------
       Appearance

       Three states cycle on click: light, dark, system. System is the
       absence of the data-appearance attribute — the page then follows
       prefers-color-scheme, same as a first-time visitor. The first paint
       is already handled by the inline script in <head>; this only wires
       the button and remembers the answer.
       ---------------------------------------------------------------------- */

    function setupAppearance() {
        var root = document.documentElement;
        var buttons = document.querySelectorAll("[data-appearance-toggle]");

        function current() {
            var set = root.getAttribute("data-appearance");
            return set === "light" || set === "dark" ? set : "system";
        }

        function next(state) {
            if (state === "light") return "dark";
            if (state === "dark") return "system";
            return "light";
        }

        function label() {
            var text = "Switch to " + next(current()) + " appearance";
            each(buttons, function (b) {
                b.setAttribute("aria-label", text);
                b.setAttribute("title", text);
            });
        }

        /* The screenshots come in two versions, and which one the browser
           fetches is decided by the media query on the <source> — which knows
           about the system setting and nothing about this button. When the
           visitor overrules the system, the query is rewritten to a plain yes
           or no; picking "system" again hands it back.

           Only the override costs a second fetch, and only for the pictures
           already on screen. Leaving both files in the page instead would cost
           it every time, for everyone. */
        function retuneFigures() {
            var state = current();
            var query = state === "system" ? "(prefers-color-scheme: dark)"
                      : state === "dark"   ? "all"
                      :                      "not all";
            each(document.querySelectorAll("[data-dark-source]"), function (source) {
                source.media = query;
            });
        }

        each(buttons, function (b) {
            b.addEventListener("click", function () {
                var state = next(current());
                if (state === "system") {
                    root.removeAttribute("data-appearance");
                    try { localStorage.removeItem("appearance"); } catch (e) { /* private browsing */ }
                } else {
                    root.setAttribute("data-appearance", state);
                    try { localStorage.setItem("appearance", state); } catch (e) { /* private browsing */ }
                }
                label();
                retuneFigures();
            });
        });

        label();
        if (current() !== "system") retuneFigures();
    }

    /* ----------------------------------------------------------------------
       Header: a hairline once the page has moved
       ---------------------------------------------------------------------- */

    function setupNav() {
        var nav = document.querySelector("[data-nav]");
        if (!nav) return;

        onScroll(function () {
            nav.classList.toggle("is-stuck", window.scrollY > 6);
        });
    }

    /* ----------------------------------------------------------------------
       Header: the page's own store badge, once it has scrolled away

       A product page repeats its store badge in the header (NAV_CTA in
       tools/chrome.py). The copy shows only when no store badge of the page
       itself is on screen, and the first one is above the window. Apple asks
       for one badge per layout, so the header copy steps aside again when
       the closing section's badge comes into view.
       ---------------------------------------------------------------------- */

    function setupNavCta() {
        var nav = document.querySelector("[data-nav]");
        var cta = document.querySelector("[data-nav-cta]");
        if (!nav || !cta || !("IntersectionObserver" in window)) return;

        var badges = Array.prototype.filter.call(
            document.querySelectorAll(".store-badge"),
            function (badge) { return !cta.contains(badge); }
        );
        if (!badges.length) return;

        var visible = new Set();
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) visible.add(entry.target);
                else visible.delete(entry.target);
            });
            var past = badges[0].getBoundingClientRect().bottom < nav.offsetHeight;
            nav.classList.toggle("has-cta", visible.size === 0 && past);
            /* The top margin is the header's height, so a badge that has gone
               under the header already counts as off screen. */
        }, { rootMargin: "-" + nav.offsetHeight + "px 0px 0px 0px", threshold: 0 });

        badges.forEach(function (badge) { observer.observe(badge); });
    }

    /* ----------------------------------------------------------------------
       The apps menu

       Opens on hover for a pointer and on click for everything else, and the
       close-on-hover-out is delayed a little so the diagonal move from the
       button to the third row does not lose the menu on the way.
       ---------------------------------------------------------------------- */

    function setupMenu() {
        var menu = document.querySelector("[data-menu]");
        if (!menu) return;

        var button = menu.querySelector(".menu__btn");
        var panel = menu.querySelector(".menu__panel");
        var timer = null;

        /* The panel is marked hidden in the markup so that it stays closed
           without JavaScript. From here on it is CSS that opens and closes it. */
        panel.hidden = false;

        function open(state) {
            window.clearTimeout(timer);
            setOpen(menu, button, state);
        }

        button.addEventListener("click", function (e) {
            e.preventDefault();
            open(!menu.classList.contains("is-open"));
        });

        if (finePointer) {
            menu.addEventListener("mouseenter", function () { open(true); });
            menu.addEventListener("mouseleave", function () {
                window.clearTimeout(timer);
                timer = window.setTimeout(function () { open(false); }, 180);
            });
        }

        document.addEventListener("click", function (e) {
            if (!menu.contains(e.target)) open(false);
        });
        document.addEventListener("keydown", function (e) {
            if (e.key === "Escape") { open(false); button.blur(); }
        });
        menu.addEventListener("focusout", function () {
            window.setTimeout(function () {
                if (!menu.contains(document.activeElement)) open(false);
            }, 0);
        });
    }

    /* ----------------------------------------------------------------------
       The mobile sheet
       ---------------------------------------------------------------------- */

    function setupSheet() {
        var button = document.querySelector("[data-nav-toggle]");
        var sheet = document.querySelector("[data-nav-sheet]");
        if (!button || !sheet) return;

        sheet.hidden = false;

        function open(state) {
            setOpen(sheet, button, state);
            document.body.style.overflow = state ? "hidden" : "";
        }

        button.addEventListener("click", function () {
            open(!sheet.classList.contains("is-open"));
        });
        each(sheet.querySelectorAll("a"), function (a) {
            a.addEventListener("click", function () { open(false); });
        });

        /* The sheet belongs to the narrow layout. Once the window is wide
           enough for the header's own links, the CSS hides the button, and an
           open sheet closes with it. Asking the button, instead of repeating
           the width of the CSS breakpoint here, keeps that width in one place. */
        window.addEventListener("resize", function () {
            if (sheet.classList.contains("is-open") && getComputedStyle(button).display === "none") {
                open(false);
            }
        });
    }

    /* ----------------------------------------------------------------------
       The manual's list of pages

       Wide enough, the list is simply there and the button is not shown. On a
       narrow screen the button folds it away, and it starts folded — the page
       the reader came for should be the first thing under the header.
       ---------------------------------------------------------------------- */

    function setupDocnav() {
        var nav = document.querySelector("[data-docside]");
        if (!nav) return;

        var button = nav.querySelector(".docside__btn");
        if (!button) return;

        button.addEventListener("click", function () {
            setOpen(nav, button, !nav.classList.contains("is-open"));
        });
    }

    /* ----------------------------------------------------------------------
       On this page

       The right-hand column of a manual page is built here rather than
       written into the markup, so it cannot disagree with the headings it
       lists. Every <h2> gets an id made from its text — unless it has one
       already, which is what a hand-written anchor is for — and the entry for
       the heading the reader is level with is marked.
       ---------------------------------------------------------------------- */

    function setupDocmap() {
        var map = document.querySelector("[data-docmap]");
        var article = document.querySelector(".doc");
        if (!map || !article) return;

        var headings = article.querySelectorAll("h2");
        if (headings.length < 2) return;   /* a list of one is not a list */

        var list = document.createElement("ul");
        var links = [];

        each(headings, function (heading) {
            if (!heading.id) {
                heading.id = heading.textContent
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "-")
                    .replace(/^-|-$/g, "");
            }
            var item = document.createElement("li");
            var link = document.createElement("a");
            link.href = "#" + heading.id;
            link.textContent = heading.textContent;
            item.appendChild(link);
            list.appendChild(item);
            links.push(link);
        });

        map.appendChild(list);
        map.hidden = false;

        onScroll(function () {
            /* The heading in force is the last one that has gone past the top
               of the reading area, not the one nearest the middle: that is the
               one whose text the reader is under. */
            var line = 120;
            var here = 0;
            each(headings, function (heading, i) {
                if (heading.getBoundingClientRect().top <= line) here = i;
            });
            links.forEach(function (link, i) {
                link.classList.toggle("is-here", i === here);
            });
        });
    }

    /* ----------------------------------------------------------------------
       Carrying a gesture from a side column into the page

       A manual page has one scrollbar, the window's, and both side columns
       are stuck to the top of it. A column taller than the window also
       scrolls inside itself, and that is where the reading breaks: a browser
       keeps a wheel or trackpad gesture on the element it started on, so at
       the end of the list the page under the pointer stands still until the
       reader lifts the finger and starts again. Scrolling back up over a
       column whose own list is already at the top does nothing at all.

       So every turn of the wheel is split: the column takes as much of it as
       its own list can use, and whatever is left over moves the page. In both
       directions, and within a single turn — one long swipe that empties the
       list keeps going down the page with the same push.
       ---------------------------------------------------------------------- */

    function setupSideScroll() {
        each(document.querySelectorAll("[data-docside], [data-docmap]"), function (column) {
            column.addEventListener("wheel", function (event) {
                if (event.ctrlKey) return;          /* a pinch, not a scroll */

                var room = column.scrollHeight - column.clientHeight;
                if (room < 1) return;               /* the column does not scroll */

                /* A mouse may report lines instead of pixels; 16 is one line
                   at the root font size this site sets. */
                var delta = event.deltaMode === 1 ? event.deltaY * 16 : event.deltaY;
                if (!delta) return;

                var at = column.scrollTop;
                var mine = Math.max(-at, Math.min(room - at, delta));
                var rest = delta - mine;
                if (!rest) return;                  /* the column uses all of it */

                /* Past here the column's own scrolling is ours to do, because
                   the event has to be stopped to keep the browser from moving
                   two things at once. */
                event.preventDefault();
                column.scrollTop = at + mine;

                /* In-page links scroll smoothly (see site.css). A gesture
                   must not: it has to land where the hand put it. */
                var root = document.documentElement;
                var behaviour = root.style.scrollBehavior;
                root.style.scrollBehavior = "auto";
                window.scrollBy(0, rest);
                root.style.scrollBehavior = behaviour;
            }, { passive: false });
        });
    }

    /* ----------------------------------------------------------------------
       Scroll reveals

       One trigger drives three things: the fade-up of a block, the fill of a
       ring, and the wipe of a screenshot.
       ---------------------------------------------------------------------- */

    function setupReveal() {
        /* A staggered list numbers its own children, so the markup only has
           to say .stagger and the CSS reads the index out of --i. */
        each(document.querySelectorAll(".stagger"), function (list) {
            each(list.children, function (child, i) {
                child.style.setProperty("--i", String(i));
            });
        });

        var items = document.querySelectorAll(".reveal, .ring, .wipe, .stagger");
        if (!items.length) return;

        if (reduced || !("IntersectionObserver" in window)) {
            each(items, function (el) { el.classList.add("is-in"); });
            return;
        }

        /* threshold 0, not a fraction: the fraction is of the element's own
           area, so a block much taller than the window could never reach it
           and would stay invisible for good. The margin at the bottom is what
           keeps a sliver at the very edge from counting. */
        onFirstSight(items, { rootMargin: "0px 0px -8% 0px", threshold: 0 }, function (el) {
            el.classList.add("is-in");
        });
    }

    /* ----------------------------------------------------------------------
       Numbers that count up the first time they are seen

       The element carries the finished value in data-count; the text in the
       markup is the same number, so a visitor without JavaScript — or with
       reduced motion — reads it straight away.
       ---------------------------------------------------------------------- */

    function setupCounters() {
        var items = document.querySelectorAll("[data-count]");
        if (!items.length || reduced || !("IntersectionObserver" in window)) return;

        onFirstSight(items, { threshold: 0.6 }, function (el) {
            var to = parseFloat(el.getAttribute("data-count"));
            var decimals = (el.getAttribute("data-count").split(".")[1] || "").length;
            var started = null;
            var duration = 1100;

            function frame(now) {
                if (started === null) started = now;
                var t = Math.min(1, (now - started) / duration);
                var eased = 1 - Math.pow(1 - t, 3);
                el.textContent = (to * eased).toFixed(decimals);
                if (t < 1) window.requestAnimationFrame(frame);
            }
            el.textContent = (0).toFixed(decimals);
            window.requestAnimationFrame(frame);
        });
    }

    /* ----------------------------------------------------------------------
       Pointer parallax on the home stage

       --px and --py are a small offset in pixels, written on the stage and
       multiplied per window by its own --depth. Only the pointer drives it;
       on a touch screen the windows keep their idle float and nothing else.
       ---------------------------------------------------------------------- */

    function setupStage() {
        var stage = document.querySelector("[data-stage]");
        if (!stage || reduced || !finePointer) return;

        var range = 14;   /* pixels at the edge of the window, before --depth */
        var queued = false;
        var x = 0, y = 0;

        window.addEventListener("pointermove", function (e) {
            x = (e.clientX / window.innerWidth - 0.5) * -2 * range;
            y = (e.clientY / window.innerHeight - 0.5) * -2 * range;
            if (queued) return;
            queued = true;
            window.requestAnimationFrame(function () {
                queued = false;
                stage.style.setProperty("--px", x.toFixed(2));
                stage.style.setProperty("--py", y.toFixed(2));
            });
        }, { passive: true });
    }

    /* ----------------------------------------------------------------------
       Drift for anything marked .parallax

       The block moves against the scroll in proportion to how far its middle
       is from the middle of the window. data-speed is the proportion.
       ---------------------------------------------------------------------- */

    function setupParallax() {
        driftEach(".parallax", function (el, box, height) {
            var speed = parseFloat(el.getAttribute("data-speed") || "0.06");
            var shift = (box.top + box.height / 2 - height / 2) * -speed;
            el.style.setProperty("--shift", shift.toFixed(1) + "px");
        });
    }

    /* ----------------------------------------------------------------------
       Drift for anything marked .settle

       The same idea as .parallax, but measured against the element's own
       travel through the viewport rather than against the page, and clamped:
       a figure drifts at most data-range pixels from where it was laid out,
       so it never separates from the text it belongs to. The amount goes into
       --drift, in pixels, and the CSS decides what to do with it.
       ---------------------------------------------------------------------- */

    function setupSettle() {
        driftEach(".settle", function (el, box, height) {
            var range = parseFloat(el.getAttribute("data-range") || "18");
            /* -1 with the element below the fold, +1 once it is above it */
            var progress = 1 - 2 * ((box.top + box.height / 2) / height);
            el.style.setProperty("--drift", (progress * range).toFixed(1));
        });
    }

    /* ----------------------------------------------------------------------
       A hero figure that stands up as the page scrolls

       --tilt is 1 while the top of the .tilt element is low in the window
       and 0 once it is in the upper fifth. The CSS turns it into an angle.
       ---------------------------------------------------------------------- */

    function setupTilt() {
        driftEach(".tilt", function (el, box, height) {
            var t = (box.top - height * 0.2) / (height * 0.55);
            el.style.setProperty("--tilt", Math.min(1, Math.max(0, t)).toFixed(3));
        });
    }

    /* ----------------------------------------------------------------------
       Where the folders land in a drop scene

       The scene drops folders on a window by hand, and a hand does not put
       them in the same place twice. --drop-x and --drop-y are the point the
       keyframes end on, and they are written again before every round.

       The range is the empty part of the window above the arrow, in
       percentages of the picture: -14% to 14% across, -20% to -14% down. The
       CSS explains where those come from. A new point is written when the
       animation starts its next round, which is the moment the folders are
       invisible — between the fade out of one round and the fade in of the
       next — so the jump is never seen.
       ---------------------------------------------------------------------- */

    function setupDropscene() {
        each(document.querySelectorAll(".dropscene"), function (scene) {
            var drag = scene.querySelector(".dropscene__drag");
            if (!drag) return;

            function place() {
                scene.style.setProperty("--drop-x", (Math.random() * 28 - 14).toFixed(1) + "%");
                scene.style.setProperty("--drop-y", (Math.random() * 6 - 20).toFixed(1) + "%");
            }

            place();
            drag.addEventListener("animationiteration", place);
        });
    }

    /* ----------------------------------------------------------------------
       Store badges open the Mac App Store itself

       The badge's href is the https address of the listing, so it works
       everywhere: on a phone, on Windows, and without JavaScript. On a Mac
       the same address with the macappstore:// scheme opens the App Store
       app straight away, instead of a web page with a second button on it.
       target="_blank" goes, because a custom scheme in a new tab leaves an
       empty tab behind.

       An app for the Mac, iPhone and iPad has the App Store badge in the
       markup. On a Mac it becomes the Mac App Store badge.
       ---------------------------------------------------------------------- */

    function setupStoreLinks() {
        if (visitorDevice() !== "mac") return;

        each(document.querySelectorAll('.store-badge[href^="https://apps.apple.com/"]'), function (a) {
            a.href = a.href.replace(/^https:/, "macappstore:");
            a.removeAttribute("target");
        });

        each(document.querySelectorAll("[data-mac-badge]"), function (img) {
            img.src = img.getAttribute("data-mac-badge");
            img.alt = "Download on the Mac App Store";
            img.width = 156;   /* the width of Apple's file; the App Store one is 120 */
        });
    }

    /* ----------------------------------------------------------------------
       Device switcher

       Each [data-devices] figure holds one panel per device, with
       data-device (an id such as "iphone") and data-label (the tab text).
       The tabs are built here, so the page writes them once per panel and
       never by hand.

       At first a switcher shows the visitor's own device. An iPad falls back
       to the Mac panel, because the Mac layout is closer to a tablet than the
       iPhone layout is. If there is no matching panel, the first panel in the
       markup is shown.

       A choice applies to every switcher on the page with the same tabs, so a
       visitor who picks iPhone under one feature sees it under all of them.
       ---------------------------------------------------------------------- */

    function setupDevices() {
        var figures = document.querySelectorAll("[data-devices]");
        if (!figures.length) return;

        var switchers = [];
        var device = visitorDevice();
        var preferred = device === "ipad" ? ["ipad", "mac"] : [device];

        function initial(switcher) {
            return preferred.filter(function (id) { return switcher.panels[id]; })[0]
                || switcher.order[0];
        }

        function select(switcher, id, focus) {
            if (!switcher.panels[id]) return;
            Object.keys(switcher.panels).forEach(function (key) {
                var on = key === id;
                switcher.panels[key].setAttribute("aria-hidden", on ? "false" : "true");
                switcher.tabs[key].setAttribute("aria-selected", on ? "true" : "false");
                switcher.tabs[key].tabIndex = on ? 0 : -1;
            });
            if (focus) switcher.tabs[id].focus();
        }

        // A choice is kept across the page, but only between figures with the
        // same tabs: choosing iPhone under a feature switches every feature
        // to the iPhone, and leaves the hero's four devices as they are.
        //
        // The other figures may be above the visitor, and a panel of another
        // height would push the page. So the page is scrolled by the same
        // amount, and the tab that was clicked stays where it was. The
        // browser's own scroll anchoring is off meanwhile: Chrome corrected
        // the scroll a frame later as well, and the tab moved by 457 px.
        function selectEverywhere(switcher, id) {
            var root = document.documentElement;
            var anchor = switcher.tabs[id];
            var before = anchor.getBoundingClientRect().top;
            root.style.overflowAnchor = "none";
            switchers.forEach(function (s) {
                if (s.key === switcher.key) select(s, id, false);
            });
            var moved = anchor.getBoundingClientRect().top - before;
            // "instant": the page scrolls smoothly, and an animated correction
            // would show the jump it is meant to hide.
            if (moved) window.scrollBy({ top: moved, behavior: "instant" });
            requestAnimationFrame(function () {
                requestAnimationFrame(function () { root.style.overflowAnchor = ""; });
            });
        }

        each(figures, function (figure) {
            var stage = figure.querySelector(".devices__stage");
            var panels = stage ? stage.querySelectorAll(":scope > [data-device]") : [];
            if (panels.length < 2) return;

            var bar = document.createElement("div");
            bar.className = "devices__tabs";
            bar.setAttribute("role", "tablist");
            bar.setAttribute("aria-label", "Device");

            var switcher = { panels: {}, tabs: {}, order: [] };
            each(panels, function (panel) {
                var id = panel.getAttribute("data-device");
                var tab = document.createElement("button");
                tab.type = "button";
                tab.className = "devices__tab";
                tab.setAttribute("role", "tab");
                tab.setAttribute("data-for", id);
                tab.textContent = panel.getAttribute("data-label") || id;
                tab.addEventListener("click", function () { selectEverywhere(switcher, id); });
                bar.appendChild(tab);
                panel.setAttribute("role", "tabpanel");
                switcher.panels[id] = panel;
                switcher.tabs[id] = tab;
                switcher.order.push(id);
            });

            // Arrow keys move along the tabs, as in any tab list.
            bar.addEventListener("keydown", function (e) {
                var step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                if (!step) return;
                e.preventDefault();
                var now = switcher.order.indexOf(e.target.getAttribute("data-for"));
                var next = switcher.order[(now + step + switcher.order.length) % switcher.order.length];
                selectEverywhere(switcher, next);
                select(switcher, next, true);
            });

            switcher.key = switcher.order.join(" ");
            figure.insertBefore(bar, figure.firstChild);
            switchers.push(switcher);
            select(switcher, initial(switcher), false);
        });
    }

    /* ----------------------------------------------------------------------
       Footer year
       ---------------------------------------------------------------------- */

    function setupYear() {
        each(document.querySelectorAll("[data-year]"), function (el) {
            el.textContent = String(new Date().getFullYear());
        });
    }

    function boot() {
        setupAppearance();
        setupNav();
        setupNavCta();
        setupMenu();
        setupSheet();
        setupDocnav();
        setupDocmap();
        setupSideScroll();
        setupReveal();
        setupCounters();
        setupStage();
        setupParallax();
        setupSettle();
        setupTilt();
        setupDropscene();
        setupStoreLinks();
        setupDevices();
        setupYear();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})();
