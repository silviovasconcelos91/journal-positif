const MIN_JUMP = 8;
const MAX_JUMP = 100;
const HAND_Y = 128; // raised hand at rest, in drawing units

// Rotation of each limb in the air.
const LIMBS = [
  ['player-arm-left', 158], ['player-arm-right', -165], ['player-leg-left', 24], ['player-leg-right', -8],
];

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const jumpFor = (ratio) => MIN_JUMP + (MAX_JUMP - MIN_JUMP) * ratio;

function percentOf(ratio) {
  const rounded = Math.round(ratio * 100);
  return ratio < 1 ? Math.min(rounded, 99) : rounded;
}

export function setupPlayer() {
  let ratio = null;
  let running = [];

  function jump() {
    running.forEach((animation) => animation.cancel());
    running = [];
    if (ratio === null || calm.matches) return;
    const height = jumpFor(ratio);
    const duration = 500 + 450 * ratio;
    const rise = { easing: 'cubic-bezier(.2, .7, .4, 1)' };
    const fall = { easing: 'cubic-bezier(.6, 0, .8, .3)' };
    running.push($('player-body').animate([
      { transform: 'translateY(0)', ...rise },
      { transform: `translateY(${-height}px)`, offset: 0.5, ...fall },
      { transform: 'translateY(0)' },
    ], { duration }));
    for (const [id, angle] of LIMBS) {
      running.push($(id).animate([
        { transform: 'rotate(0)' },
        { transform: `rotate(${angle}deg)`, offset: 0.35 },
        { transform: `rotate(${angle}deg)`, offset: 0.6 },
        { transform: 'rotate(0)' },
      ], { duration }));
    }
    if (ratio === 1) {
      running.push($('player-ball').animate([
        { transform: 'translate(0, 0)', easing: 'ease-in' },
        { transform: 'translate(150px, 185px)', opacity: 1, offset: 0.5 },
        { transform: 'translate(150px, 185px)', opacity: 0, offset: 0.6 },
        { transform: 'translate(0, 0)', opacity: 0, offset: 0.61 },
        { transform: 'translate(0, 0)', opacity: 1 },
      ], { duration: 1100, delay: duration / 2 }));
    }
  }

  function pose() {
    const still = calm.matches && ratio !== null;
    $('player-body').style.transform = still ? `translateY(${-jumpFor(ratio)}px)` : '';
    for (const [id, angle] of LIMBS) $(id).style.transform = still ? `rotate(${angle}deg)` : '';
  }

  $('player').addEventListener('click', jump);
  calm.addEventListener('change', pose);

  return {
    // `value` goes from 0 to 1, or is null without any goal.
    show(value) {
      ratio = value;
      const percent = value === null ? '' : `${percentOf(value)} %`;
      $('player-percent').textContent = percent;
      $('player').setAttribute('aria-label', percent ? `Volleyeur, objectifs atteints à ${percent}` : 'Volleyeur');
      $('player-mark').style.display = value === null ? 'none' : '';
      $('player-mark').style.transform = `translateY(${HAND_Y - jumpFor(value ?? 0)}px)`;
      pose();
      jump();
    },
  };
}
