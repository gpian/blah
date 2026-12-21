(function () {
  const D = window.DRYY, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const thread = $("#thread"), ask = $("#ask"), status = $("#status");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Every answer below is Dr. Yang's own wording from dryiyang.com. */
  const Q = {
    start: { q: null, a: [
      "Hello, and welcome. 你好！",
      "I work with adolescents, adults, couples, and groups in English and Mandarin Chinese. What would you like to know?"
    ], next: ["who", "approach", "services", "online", "fit"] },

    who: { q: "Who do you work with?", a: [
      "I work with adolescents, adults, couples, and groups in English and Mandarin Chinese.",
      "My specialty lies in promoting the wellness and success of international students and immigrants, and helping repair and grow cross-cultural marriages and parent-child relationships.",
      "Issues mostly evolve around depression, anxiety, trauma, grief, adjustment, identity, self-defeating behaviors, and dysfunctional close relationships."
    ], next: ["approach", "training", "parents"] },

    approach: { q: "What is your approach like?", a: [
      "It takes tremendous courage to see a therapist. A safe environment and a trustful relationship are the first things I provide.",
      "People are complex; your ethnicity, sexuality, spirituality, personality, values, and unique background will be appreciated here. I will listen to you carefully and understand you deeply.",
      { quote: "It’s the way you look at her. She starts to look at herself the way you look at her and see the person you see.", cite: "What my supervisor told me, when I asked what had worked in a treatment" },
      "I integrate mindfulness, psychodynamic, cognitive-behavioral, dialectical-behavioral, and multicultural approaches. The most rewarding aspect of my approach is: it works!"
    ], next: ["voices", "training", "start"] },

    services: { q: "What services do you offer?", a: [
      { list: ["Individual therapy — adults & adolescents", "Couples therapy", "Group therapy", "Teletherapy", "Psychological evaluation", "School consultation", "Workshops & invited talks", "Clinical supervision"] },
      "Which would you like to hear more about?"
    ], next: ["groups", "evaluation", "online", "schools", "supervision"] },

    groups: { q: "Tell me about groups.", a: [
      "I love running groups. Past groups include DBT Skills System, social anxiety, anger management, SMART Recovery, meditation, process groups, and support groups for family members whose child has mental disorders."
    ], next: ["services", "fit"] },

    evaluation: { q: "What does an evaluation involve?", a: [
      "If you are wondering if you have depression, anxiety, or just something seems to be wrong, I am here to evaluate the situation for you and make recommendations for your next step towards your mental health and well-being.",
      "Evaluation can include diagnostic interviews, learning disabilities assessment, ADHD assessment, and personality tests."
    ], next: ["services", "fit"] },

    online: { q: "Can we meet online?", a: [
      "Yes. I utilize a secure, HIPAA-compliant live video-conferencing platform to provide evaluation, diagnosis, and personalized treatment. The online platform is free and easy to use.",
      "I’m licensed in Massachusetts and California."
    ], next: ["fit", "services"] },

    schools: { q: "Do you work with schools and organizations?", a: [
      "I provide consultation for school counselors and staff to develop effective interventions for international students.",
      "I also provide workshops to Employee Resource Groups on issues that bridge mental wellness and cultural understanding — former clients include MIT and Broad Institute of MIT and Harvard — and give invited speeches at organizations in the US and China, including Harvard, MIT, Columbia University, 北京十一学校 and 华南师大附中."
    ], next: ["training", "fit"] },

    supervision: { q: "Do you supervise clinicians?", a: [
      "I provide regular and as-needed supervision and consultation to licensed and to-be-licensed mental health professionals to foster treatment efficacy and professional growth."
    ], next: ["training", "fit"] },

    training: { q: "What is your training?", a: [
      "I received my master’s degree from Oxford University, doctorate from Cornell University, and completed my postdoc at Harvard Medical School.",
      "At Massachusetts Mental Health Center, Beth Israel Deaconess and Cambridge Health Alliance, I received intense training in CBT for Psychosis, DBT for Borderline Personality Disorder, and short-term psychodynamic psychotherapy for Anxiety Disorders.",
      "I also serve as the Director of China Psychoeducation at Center for Cross Cultural Student Emotional Wellness, a Harvard Medical School affiliated organization."
    ], next: ["voices", "fit"] },

    voices: { q: "What do clients say?", a: [
      { quote: "I feel freed from the shame and the intrusive memories that I thought I would have to carry forever.", cite: "Client" },
      { quote: "I felt seen—gently and patiently understood by Dr. Yang. It was like a warm spring breeze.", cite: "Client · 春风拂面" },
      { quote: "Our sessions have brought me to living a truer and fuller version of myself. Yi changed me and changed my life.", cite: "Client" }
    ], next: ["fit", "approach"] },

    parents: { q: "I’m a parent worried about my child.", a: [
      "A lot of my articles are addressed to the parents about how to bridge the generational and cultural gap with their children who are studying abroad.",
      { book: true },
      { posts: ["亲子", "儿童期"] }
    ], next: ["fit", "read"] },

    read: { q: "What can I read or watch?", a: [
      "My writing can be found in a published book, as well as on my Blog and my WeChat Official Account “杨意谈心” (ID: DrYiYang).",
      { posts: [] },
      { links: [["All articles", "https://www.dryiyang.com/blog/"], ["YouTube videos", D.contact.youtube]] }
    ], next: ["parents", "fit"] },

    fit: { q: "How do I get started?", a: [
      "Please feel free to contact me for an initial consultation. And take your time finding a therapist you like, who seems open-minded and non-defensive, or who you feel appreciates your unique challenges and hopes. You deserve good company for this courageous journey.",
      { contact: true }
    ], next: ["crisis", "start"] },

    crisis: { q: "I need help right now.", a: [
      { crisis: true }
    ], next: ["fit", "start"] }
  };
  Q.start.q = "Back to the start";

  const bubble = part => {
    if (typeof part === "string") return `<p>${esc(part).replace(/([\u4e00-\u9fff“”《》，、]+)/g, '<span lang="zh-CN">$1</span>')}</p>`;
    if (part.quote) return `<blockquote>“${esc(part.quote)}”<cite>${esc(part.cite)}</cite></blockquote>`;
    if (part.list) return `<ul class="mlist">${part.list.map(x => `<li>${esc(x)}</li>`).join("")}</ul>`;
    if (part.book) return `<a class="mbook" href="https://www.dryiyang.com/book/"><img src="../assets/img/book.png" alt="" width="62" height="85"><span><b lang="zh-CN">《我的孩子抑郁了，我却以为他只是不开心》</b><small>China Machine Press, 2023 · ${D.bookStores.flatMap(r => r.stores.map(s => s[0])).slice(0, 3).join(" · ")}…</small></span></a>`;
    if (part.posts) {
      const list = (part.posts.length ? D.posts.filter(p => p.cats.some(c => part.posts.includes(c))) : D.posts).slice(0, 3);
      return `<div class="mposts">${list.map(p => `<a href="${p.url}"><img src="../assets/img/${p.img}" alt="" width="120" height="80" loading="lazy"><span lang="zh-CN">${esc(p.title)}</span></a>`).join("")}</div>`;
    }
    if (part.links) return `<p class="mlinks">${part.links.map(([t, u]) => `<a href="${u}">${esc(t)} →</a>`).join("")}</p>`;
    if (part.contact) return `<div class="mcontact"><a href="mailto:yiyangphd@gmail.com?subject=Initial%20consultation"><b>Email</b>yiyangphd@gmail.com</a><a href="tel:+16175204966"><b>Call</b>+1 617 520 4966</a><a href="mailto:yiyangphd@qq.com"><b>Email (China)</b>yiyangphd@qq.com</a><span><b>WeChat</b>杨意谈心 · DrYiYang</span><a href="${D.contact.psychologyToday}"><b>Profile</b>Psychology Today</a></div>`;
    if (part.crisis) return `<div class="mcrisis"><b>If you are in immediate danger or thinking about suicide:</b><p>In the US, call or text <a href="tel:988">988</a> (Suicide &amp; Crisis Lifeline) or call <a href="tel:911">911</a>. In mainland China, call 120 or 110. Or go to the nearest emergency room.</p><p>Messages to my practice aren’t monitored around the clock.</p></div>`;
    return "";
  };

  let busy = false;
  const wait = ms => new Promise(r => setTimeout(r, calm ? 0 : ms));
  const scrollEnd = () => thread.lastElementChild && thread.lastElementChild.scrollIntoView({ block: "end", behavior: calm ? "auto" : "smooth" });

  async function say(id, fromUser) {
    if (busy) return; busy = true;
    const node = Q[id];
    ask.innerHTML = "";
    if (fromUser) { thread.insertAdjacentHTML("beforeend", `<li class="msg msg--me"><p>${esc(node.q)}</p></li>`); scrollEnd(); await wait(350); }
    for (const part of node.a) {
      status.textContent = "typing…";
      thread.insertAdjacentHTML("beforeend", `<li class="msg msg--typing" aria-hidden="true"><i></i><i></i><i></i></li>`); scrollEnd();
      await wait(Math.min(1400, 450 + (typeof part === "string" ? part.length * 4 : 400)));
      thread.lastElementChild.remove();
      thread.insertAdjacentHTML("beforeend", `<li class="msg msg--her">${bubble(part)}</li>`); scrollEnd();
      await wait(180);
    }
    status.textContent = "Choose a question below";
    ask.innerHTML = node.next.filter(n => n !== id).map(n => `<button type="button" data-q="${n}">${esc(Q[n].q)}</button>`).join("");
    busy = false;
  }
  ask.addEventListener("click", e => { const b = e.target.closest("button"); if (b) say(b.dataset.q, true); });
  $("#restart").addEventListener("click", () => { if (busy) return; thread.innerHTML = ""; say("start"); });
  say("start");
})();
