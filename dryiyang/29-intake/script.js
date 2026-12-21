(function () {
  document.documentElement.classList.add("js");
  var form = document.getElementById("intake");
  var steps = Array.prototype.slice.call(form.querySelectorAll(".step"));
  var N = steps.length, cur = 0;
  var prev = document.getElementById("prev"), next = document.getElementById("next");
  var fill = document.getElementById("fill"), stepnum = document.getElementById("stepnum");
  var draft = document.getElementById("draft");
  var TO = ["yiyangphd@gmail.com", "yiyangphd@qq.com"];

  function val(name) { var el = form.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : ""; }
  function vals(name) { return Array.prototype.map.call(form.querySelectorAll('input[name="' + name + '"]:checked'), function (e) { return e.value; }); }
  function text(id) { return document.getElementById(id).value.trim(); }

  function compose() {
    var lines = [];
    lines.push("Dear Dr. Yang,");
    lines.push("");
    lines.push("I would like to ask about an initial consultation.");
    lines.push("");
    lines.push("For: " + (val("for") || "—"));
    lines.push("Preferred language: " + (val("language") || "—"));
    var t = vals("topics");
    if (t.length) lines.push("Areas: " + t.join(", "));
    if (val("location")) lines.push("Location during sessions: " + val("location"));
    if (text("f-reach")) lines.push("Best way to reply: " + text("f-reach"));
    if (text("f-msg")) { lines.push(""); lines.push(text("f-msg")); }
    lines.push("");
    lines.push("Thank you,");
    lines.push(text("f-name") || "");
    return lines.join("\n").replace(/\n+$/, "");
  }
  function subject() {
    var lang = val("language") === "Mandarin 中文" ? "咨询预约 / " : "";
    return lang + "Initial consultation request" + (text("f-name") ? " — " + text("f-name") : "");
  }
  function mailto(addr) { return "mailto:" + addr + "?subject=" + encodeURIComponent(subject()) + "&body=" + encodeURIComponent(compose()); }

  function show(i, focus) {
    cur = Math.max(0, Math.min(N - 1, i));
    steps.forEach(function (s, k) { s.classList.toggle("on", k === cur); });
    fill.style.width = ((cur + 1) / N * 100) + "%";
    stepnum.textContent = cur < N - 1 ? "Step " + (cur + 1) + " of " + (N - 1) : "Review";
    prev.classList.toggle("hide", cur === 0);
    next.classList.toggle("hide", cur === N - 1);
    next.textContent = cur === N - 2 ? "Review request" : "Continue";
    if (cur === N - 1) {
      draft.textContent = "To: " + TO[0] + "\nSubject: " + subject() + "\n\n" + compose();
      document.getElementById("send-gmail").href = mailto(TO[0]);
      document.getElementById("send-qq").href = mailto(TO[1]);
    }
    if (focus) {
      var target = steps[cur].querySelector("h3.q") || steps[cur].querySelector("input:checked") || steps[cur].querySelector("input, textarea");
      if (target) target.focus();
    }
  }
  function valid() {
    if (cur === 0 && !val("for")) {
      var e = document.getElementById("err-1"); e.hidden = false;
      form.querySelector('input[name="for"]').focus();
      return false;
    }
    return true;
  }
  next.addEventListener("click", function () { if (valid()) show(cur + 1, true); });
  prev.addEventListener("click", function () { show(cur - 1, true); });
  form.addEventListener("change", function (e) {
    if (e.target.name === "for") document.getElementById("err-1").hidden = true;
    if (e.target.name === "location") document.getElementById("loc-note").hidden = e.target.value !== "Somewhere else";
  });
  // Enter in a text input moves on instead of submitting
  form.addEventListener("submit", function (e) { e.preventDefault(); if (cur < N - 1 && valid()) show(cur + 1, true); });

  document.getElementById("copy").addEventListener("click", function () {
    var out = document.getElementById("copied"), t = "Subject: " + subject() + "\n\n" + compose();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(t).then(function () { out.textContent = "Copied. Paste it into an email to " + TO[0] + " or a WeChat message to DrYiYang."; },
        function () { out.textContent = "Couldn’t copy automatically — select the text above instead."; });
    } else { out.textContent = "Select the text above to copy it."; }
  });

  show(0, false);
})();
