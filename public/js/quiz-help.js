// What each quiz is, for the quiz buttons. On a computer it
// pops up while you hover (or tab onto) the button, in the same pop-up as the upload
// help. The listeners sit on a wrapper, because a locked (disabled) button gets none.
// Phones skip it: there the quizzes explain themselves once they start.

const QUIZZES = {
  who: {
    title: 'WHO ARE YOU? · about 2 minutes',
    steps: [
      'Name <b>three artists you listen to</b>, from three different genres.',
      'Click every artist you <b>know</b>: at least <b>15 clicks</b>, up to 25.',
      'This one is only about <b>who you know</b>. Liking comes later, in <b>MUSIC MATCHER</b>.',
      '<b>None of these</b> shuffles in new ones.',
      'Your songs on <b>Play it safe</b> are rebuilt around your answers.'
    ]
  },
  niche: {
    title: 'NICHE OR NOT · rapid fire',
    steps: [
      '<b>Rapid fire:</b> type an artist you know and hit Enter. Then the next. And the next.',
      'Every name tells me more about <b>your style</b>. No wrong answers.',
      'Three similar artists show up next to them: <b>click the ones you know</b>. <b>No Likey</b> shatters one you can\'t stand.',
      'Add as many as you can think of, then press <b>Done</b>.'
    ]
  },
  super: {
    title: 'MUSIC MATCHER · as long as you like',
    intro: "A dating app but for music? This isn't about if you know them, but which artists do you actually like?",
    steps: [
      'Swipe <b>right</b>: I like them.',
      'Swipe <b>left</b>: not for me.',
      'Swipe <b>down</b>: never heard of them.',
      'Swipe <b>up</b>: flip the card for their profile.',
      'Every swipe is saved as you go. Press <b>I\'m done</b> when you\'re ready.'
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
    pop.innerHTML = `<p class="help-title">${quiz.title}</p>${quiz.intro ? `<p class="help-intro">${quiz.intro}</p>` : ''}<ol>${quiz.steps.map((s) => `<li>${s}</li>`).join('')}</ol>${lock}`;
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
