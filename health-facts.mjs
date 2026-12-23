import {dayKey} from './model.mjs?v=43';
const wellbeing='https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/five-steps-to-mental-wellbeing/';
export const facts=[
  ['Small walks count','A brisk 10-minute walk can benefit your health. Small steps count.','https://www.nhs.uk/live-well/exercise/walking-for-health/'],
  ['Connection is care','Feeling connected supports wellbeing. A small hello is a lovely start.',wellbeing],
  ['Stay curious','Learning a new skill can build confidence and a sense of purpose.',wellbeing],
  ['Kindness goes both ways','Kindness can support your wellbeing, too. Small gestures connect us.',wellbeing],
  ['A moment to notice','Noticing the present moment can support wellbeing. Pause and look around.',wellbeing],
  ['Movement lifts more than muscles','Movement can support mood, sleep and energy. Everyday activity counts.','https://www.nhs.uk/live-well/exercise/exercise-health-benefits/'],
  ['Strength for everyday life','Strengthening activities help maintain muscles and bones as we age.','https://www.nhs.uk/live-well/exercise/how-to-improve-strength-flexibility/']
];
// Use the same UK calendar day as the medicine plan; no network or stored state.
export function factForDay(date=dayKey()){
  const day=Math.floor(Date.parse(date+'T00:00:00Z')/86400000);
  return facts[((day%facts.length)+facts.length)%facts.length];
}
export function healthFactCard(date=dayKey()){
  const [title,copy]=factForDay(date);
  return `<section class="health-fact" aria-label="Daily health inspiration"><p class="fact-eyebrow">Interesting health facts</p><p class="fact-copy">${copy} <a href="#about" data-view="about" aria-label="Info: content licence for ${title}">Info</a></p></section>`;
}
