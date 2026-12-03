/* Lily Path shared data: one place for facts several apps use.
   Apps load it with <script src="lily-data.js"></script> and read window.LILY_DATA.
   Every app keeps its own built-in copy as a fallback, so nothing breaks if this file is missing.
   NEVER put student names or rosters here. Leaders and group members live in Supabase (leader_groups). */
window.LILY_DATA = {
  version: 1,

  /* Leader Locator default group colors (the bright spectrum from the "brighter group colors" update). */
  groupColors: [
    { name: 'Red', hex: '#FF1F1F' }, { name: 'Orange', hex: '#FF8A00' }, { name: 'Yellow', hex: '#FFE500' },
    { name: 'Lime', hex: '#9BE31B' }, { name: 'Green', hex: '#16B84E' }, { name: 'Cyan', hex: '#00C8E8' },
    { name: 'Blue', hex: '#1E5BFF' }, { name: 'Purple', hex: '#8A2BE2' }, { name: 'Pink', hex: '#FF3FA4' },
    { name: 'White', hex: '#FFFFFF' }
  ],

  /* Leaders: a froggy head means "group leader". Names come from Supabase, not from here. */
  leaders: { icon: '🐸', label: 'froggy leader', groupSizes: [2, 3] },

  /* Team workout plans used by the Workout Wednesday decks. */
  workouts: {
    kinder: {
      title: 'Make 20',
      exercises: ['jumping jacks', 'squats', 'push-ups', 'frog jumps', 'mountain climbers', 'sit-ups', 'high knees', 'calf raises']
    },
    third: {
      title: 'Order of operations',
      exercises: ['calf raises', 'squats', 'jumping jacks', 'push-ups', 'lunges', 'mountain climbers', 'sit-ups', 'high knees'],
      /* the problem the deck opens with */
      coachProblem: {
        t: '((7 × 7) + (9 × 33)) − 148',
        s: ['Parentheses first: 7 × 7 = 49 and 9 × 33 = 297', 'Add: 49 + 297 = 346', 'Subtract: 346 − 148 = 198'],
        a: 198
      }
    }
  }
};
