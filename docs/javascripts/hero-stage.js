(function () {
  var activeCleanup = null;

  function initHeroStage() {
    if (typeof activeCleanup === "function") {
      activeCleanup();
      activeCleanup = null;
    }

    var stage = document.querySelector("[data-hero-stage]");
    if (!stage) return;

    var cards = Array.prototype.slice.call(stage.querySelectorAll("[data-stage-card]"));
    var tabs = Array.prototype.slice.call(stage.querySelectorAll("[data-stage-tab]"));
    var total = cards.length;
    if (total < 3 || tabs.length !== total) return;

    var activeIndex = 0;
    var timerId = null;
    var isPaused = false;
    var reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function render() {
      cards.forEach(function (card, index) {
        var offset = (index - activeIndex + total) % total;
        var pos =
          offset === 0
            ? "front"
            : offset === 1
              ? "right"
              : offset === total - 1
                ? "left"
                : "back";
        card.setAttribute("data-pos", pos);
        card.setAttribute("aria-hidden", offset === 0 ? "false" : "true");
        card.tabIndex = pos === "left" || pos === "right" ? 0 : -1;
      });

      tabs.forEach(function (tab, index) {
        var isCurrent = index === activeIndex;
        tab.setAttribute("aria-selected", isCurrent ? "true" : "false");
        tab.classList.toggle("is-active", isCurrent);
      });
    }

    function stopTimer() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    }

    function startTimer() {
      stopTimer();
      if (reducedMotion || isPaused || document.hidden) return;
      timerId = window.setInterval(function () {
        activeIndex = (activeIndex + 1) % total;
        render();
      }, 4200);
    }

    function goTo(index) {
      activeIndex = ((index % total) + total) % total;
      render();
      startTimer();
    }

    var listeners = [];
    function listen(target, event, handler) {
      target.addEventListener(event, handler);
      listeners.push(function () {
        target.removeEventListener(event, handler);
      });
    }

    cards.forEach(function (card, index) {
      listen(card, "click", function () {
        if (index !== activeIndex) goTo(index);
      });
      listen(card, "keydown", function (event) {
        if ((event.key === "Enter" || event.key === " ") && index !== activeIndex) {
          event.preventDefault();
          goTo(index);
        }
      });
    });

    tabs.forEach(function (tab, index) {
      listen(tab, "click", function () {
        goTo(index);
      });
    });

    listen(stage, "mouseenter", function () {
      isPaused = true;
      stopTimer();
    });

    listen(stage, "mouseleave", function () {
      isPaused = false;
      startTimer();
    });

    listen(document, "visibilitychange", function () {
      if (document.hidden) {
        stopTimer();
      } else {
        startTimer();
      }
    });

    render();
    startTimer();

    activeCleanup = function () {
      stopTimer();
      listeners.forEach(function (off) {
        off();
      });
    };
  }

  if (typeof window.document$ !== "undefined" && window.document$.subscribe) {
    window.document$.subscribe(initHeroStage);
  } else if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initHeroStage);
  } else {
    initHeroStage();
  }
})();
