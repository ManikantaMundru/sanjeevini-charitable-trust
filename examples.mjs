// These illustrations are separate from the trust's records and impact figures.
// They are added to legacy copies on read, never by rewriting live R2 objects.
const examples = {
  "events": [
    {
      "id": "sunday-breakfast",
      "album": "Community meals",
      "title": "Sunday breakfast service",
      "location": "Jayanagar, Bengaluru",
      "date": "2027-01-17T08:00",
      "details": "A Sunday kitchen team could set out breakfast, serve the first round of idlis and pack portions for neighbours who cannot make the trip. New volunteers could start at the water table.",
      "sample": true,
      "exampleId": "breakfast",
      "end": "2027-01-17T10:00"
    },
    {
      "id": "read-together",
      "album": "Reading circle",
      "title": "Read together",
      "location": "Kuvempunagar, Mysuru",
      "date": "2027-02-06T10:30",
      "details": "A morning of Kannada and English stories in small groups. Children could pick a favourite character, draw a new ending and take home a bookmark they made with a reading partner.",
      "sample": true,
      "exampleId": "reading",
      "end": "2027-02-06T12:00"
    }
  ],
  "posts": [
    {
      "category": "Event highlights",
      "sample": true,
      "image": "meals",
      "album": "Community meals",
      "title": "A meal served on banana leaves",
      "intro": "Behind a shared lunch is a team that starts work long before the first plate is filled.",
      "body": [
        "The first job was finding a cool place to sit. Volunteers spread blue mats in the shade and laid out fresh banana leaves in two rows. By the time the rice was ready, the children had already found seats beside their friends.",
        "One team carried the food, another poured water and a third checked who wanted seconds. A volunteer sat at the end of each row to help younger children settle in.",
        "For someone volunteering for the first time, serving water was an easy way to join in. By the end of lunch, the last few volunteers were washing the serving vessels and folding the mats together."
      ],
      "exampleId": "leaves"
    },
    {
      "category": "Blog",
      "sample": true,
      "image": "learning",
      "album": "Reading circle",
      "title": "What can you teach with one slate?",
      "intro": "Three simple ways to make a reading session feel like a game.",
      "body": [
        "Start with a sound. Ask a child to name something they can see, then say the first sound slowly together. Draw its letter on the slate and let them trace it with a finger.",
        "Next, swap places. Give the child the chalk and ask them to teach you a letter. Let them pick a word in the language they use at home. Having the chance to be the teacher can make a shy learner want another turn.",
        "Finish with a drawing. Ask the child to sketch the word and tell a tiny story about it. Before wiping the slate clean, ask which part they would like to try again next time."
      ],
      "exampleId": "slate"
    },
    {
      "category": "Event highlights",
      "sample": true,
      "image": "gathering",
      "title": "A celebration around the rangoli",
      "intro": "Flowers, lamps and a courtyard brought neighbours together for an evening of celebration.",
      "body": [
        "The courtyard filled up slowly. A few people marked out the centre of the rangoli while others sorted flowers by colour. Children took turns adding petals to the outer edge.",
        "As the lamps came out, everyone stepped back to see the pattern as a whole. Some families had come together, while others met for the first time over a tray of flowers.",
        "The most useful invitation of the evening was a simple one. Would you like to help finish this corner? It gave even the newest arrivals a place in the circle."
      ],
      "exampleId": "rangoli"
    }
  ],
  "volunteers": [
    {
      "name": "Ananya Rao",
      "role": "Reading mentor · Mysuru",
      "bio": "Ananya folds a sheet of paper into a little book. Each child draws a scene, then tells her what to write underneath in Kannada or English. At the end of the morning, the children read their books to one another.",
      "sample": true,
      "exampleId": "mentor"
    },
    {
      "name": "Kiran Shetty",
      "role": "Community kitchen · Bengaluru",
      "bio": "Kiran learned to serve breakfast by pouring water alongside a regular volunteer. Now he pairs each newcomer with a kitchen teammate and keeps an eye out for anyone who needs a seat in the shade.",
      "sample": true,
      "exampleId": "kitchen"
    }
  ],
  "locations": [
    {
      "city": "Hubballi",
      "x": 26,
      "y": 70,
      "sample": true,
      "title": "Neighbourhood health desk",
      "text": "A welcome desk could help families find their way around a health camp. Volunteers would explain the order of visits, look after the waiting area and help people find the right counter for follow-up appointments.",
      "exampleId": "health-desk"
    },
    {
      "city": "Hyderabad",
      "x": 36,
      "y": 63.5,
      "sample": true,
      "title": "A lending library",
      "text": "Two shelves of books could travel between neighbourhood reading groups each month. Children would choose the next collection and leave a handwritten recommendation inside a favourite book.",
      "exampleId": "library"
    }
  ]
};

const keys = {events:'title', posts:'title', volunteers:'name', locations:'city'};
const normalized = value => String(value || '').trim().toLowerCase();

export function withExamples(data) {
  if (!data || data.examplesVersion) return data;
  const result = {...data, examplesVersion:1};
  for (const [section, field] of Object.entries(keys)) {
    const rows = result[section] = [...(data[section] || [])];
    for (const entry of examples[section]) {
      if (rows.length >= (section === 'locations' ? 80 : 100)) break;
      if (rows.some(row => normalized(row[field]) === normalized(entry[field]) ||
        row.exampleId === entry.exampleId || (entry.id && row.id === entry.id))) continue;
      rows.push(structuredClone(entry));
    }
  }
  return result;
}

// Only the designated examples can be published with a sample label.
// Other drafts still require review before going live.
export function hasUnreviewedSamples(data) {
  return Object.entries(examples).some(([section, items]) =>
    data[section]?.some(row => row.sample && !items.some(item => row.exampleId === item.exampleId)));
}
