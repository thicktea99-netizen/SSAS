// The seven steps, shown both on the Home page and in the tour

export const STEPS = [
  {
    icon: 'batch',
    title: 'Create a batch',
    text: 'A batch is one cohort of students. Go to Batches and create one. The first batch becomes the active batch automatically.',
  },
  {
    icon: 'students',
    title: 'Add students',
    text: 'Add students one by one, or import a whole class from an Excel or CSV file.',
  },
  {
    icon: 'supervisors',
    title: 'Add supervisors',
    text: 'Add your supervisors, then tick who takes part in the batch and set how many students each can supervise. "Split evenly" does the sums for you.',
  },
  {
    icon: 'shuffle',
    title: 'Run the shuffle',
    text: 'Once the lists are final, run the shuffle. It creates the numbered cards and locks the students and capacities. It can only be done once.',
  },
  {
    icon: 'toggle',
    title: 'Switch on the link',
    text: 'On the Draw page, switch the student link on. It only works for the active batch after the shuffle.',
  },
  {
    icon: 'share',
    title: 'Share the link',
    text: 'Copy the link and send it to the students. They log in with their Student ID and pick a card on their phones.',
  },
  {
    icon: 'export',
    title: 'Review and export',
    text: 'Watch the picks arrive live on the Results page, then download the final list in Excel.',
  },
]

const ICONS = {
  welcome: (
    <>
      <path d="M2 9l10-5 10 5-10 5-10-5z" />
      <path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5" />
    </>
  ),
  batch: (
    <>
      <path d="M12 3l9 5-9 5-9-5 9-5z" />
      <path d="M3 13l9 5 9-5" />
    </>
  ),
  students: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <circle cx="17" cy="9" r="2.4" />
      <path d="M16 14.2c2.9.2 5 2.5 5 5.3" />
    </>
  ),
  supervisors: (
    <>
      <circle cx="10" cy="8" r="3.4" />
      <path d="M3.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5" />
      <path d="M16.5 10.5l2 2 3.5-4" />
    </>
  ),
  shuffle: (
    <>
      <path d="M3 7h3.5c2 0 3.2.9 4.3 2.6l2.4 3.8c1.1 1.7 2.3 2.6 4.3 2.6H21" />
      <path d="M18 14l3 3-3 3" />
      <path d="M3 17h3.5c1.4 0 2.4-.4 3.2-1.2" />
      <path d="M13.5 8.2c.8-.8 1.8-1.2 3.2-1.2H21" />
      <path d="M18 4l3 3-3 3" />
    </>
  ),
  toggle: (
    <>
      <rect x="2" y="7" width="20" height="10" rx="5" />
      <circle cx="16" cy="12" r="3" />
    </>
  ),
  share: (
    <>
      <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
    </>
  ),
  export: (
    <>
      <path d="M12 3v12" />
      <path d="M7 11l5 5 5-5" />
      <path d="M4 20h16" />
    </>
  ),
}

export function StepIcon({ name, size = 28 }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  )
}