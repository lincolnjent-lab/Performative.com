// What each quiz is, for the WHO ARE YOU? and SUPER SPECIFIC buttons. On a computer it
// pops up while you hover (or tab onto) the button, in the same pop-up as the upload
// help. The listeners sit on a wrapper, because a locked (disabled) button gets none.
// Phones skip it: there the quizzes explain themselves once they start.

const QUIZZES = {
  who: {
    title: 'WHO ARE YOU? · about 2 minutes',
    steps: [
      'Name <b>three artists you listen to</b>, from three different genres.',
      'Click every artist you <b>know</b>: at least <b>15 clicks</b>, up to 25.',
      'This one is only about <b>who you know</b>. Liking comes later, in <b>SUPER SPECIFIC</b>.',
      '<b>None of these</b> shuffles in new ones.',
      'Your songs on <b>Play it safe</b> are rebuilt around your answers.'
    ]
  },
  niche: {
    title: 'NICHE OR NOT · as many as you like',
    steps: [
      'Type an artist you know that could be considered <b>niche</b>, then submit. One at a time.',
      'I tell you if they\'re <b>niche or not</b>, from how many fans they have.',
      'Three similar artists show up next to them: <b>click the ones you know</b>. <b>No Likey</b> shatters one you can\'t stand.',
      'Add a few for a deeper look at your style, then press <b>Done</b>.'
    ]
  },
  super: {
    title: 'SUPER SPECIFIC · as long as you like',
    steps: [
      'Artists come up one at a time, from your genres and beyond.',
      "You've shown me who you know. Now: swipe <b>right</b> if you like them, <b>left</b> if they're not for you, <b>down</b> if you've never heard of them, <b>up</b> for their profile.",
      'Every swipe is saved as you go, so stop whenever you like.',
      'Press <b>I\'m done</b> and your picks get sharper.'
    ],
    locked: 'Unlocks once you finish <b>WHO ARE YOU?</b> or <b>NICHE OR NOT</b>'
  }
};

export function initQuizHelp() {
  const laptop = window.matchMedia('(hover: hover) and (min-width: 640px)');
  const pop = document.createElement('div');
  pop.className = 'upload-help quiz-help';
  pop.id = 'quiz-help';
  pop.setAttribute('role', 'tooltip');
  pop.hidden = true;
  document.body.append(pop);
  let hideTimer;

  function show(wrap) {
    if (!laptop.matches) return;
    clearTimeout(hideTimer);
    const quiz = QUIZZES[wrap.dataset.quiz];
    const btn = wrap.querySelector('button');
    const lock = btn.disabled && quiz.locked ? `<p class="help-lock">${quiz.locked}</p>` : '';
    pop.innerHTML = `<p class="help-title">${quiz.title}</p><ol>${quiz.steps.map((s) => `<li>${s}</li>`).join('')}</ol>${lock}`;
    pop.hidden = false;
    const r = wrap.getBoundingClientRect();
    const w = pop.offsetWidth;
    const left = Math.min(Math.max(12, r.left + r.width / 2 - w / 2), window.innerWidth - w - 12);
    pop.style.left = `${left + window.scrollX}px`;
    pop.style.top = `${r.bottom + window.scrollY + 10}px`;
    pop.style.setProperty('--arrow-x', `${r.left + r.width / 2 - left}px`);
    btn.setAttribute('aria-describedby', pop.id);
  }
  const hide = () => {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { pop.hidden = true; }, 150);
  };

  document.querySelectorAll('.quiz-pick').forEach((wrap) => {
    wrap.addEventListener('mouseenter', () => show(wrap));
    wrap.addEventListener('mouseleave', hide);
    wrap.addEventListener('focusin', () => show(wrap));
    wrap.addEventListener('focusout', hide);
    wrap.addEventListener('click', () => { pop.hidden = true; }); // the quiz starts: out of the way
  });
  pop.addEventListener('mouseenter', () => clearTimeout(hideTimer));
  pop.addEventListener('mouseleave', hide);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.hidden = true; });
}
