// Keep public editorial content separate from the display logic.
// Article and event examples must be reviewed by the trust before public launch.
const content = {
  giving: [{qr:'',bank:'',holder:'',account:'',ifsc:''}],
  volunteers: [
    {name:'Ananya Rao',role:'Reading mentor · Mysuru',bio:'On Saturdays, Ananya helps children make bilingual storybooks from folded sheets of paper.',sample:true},
    {name:'Kiran Shetty',role:'Community kitchen · Bengaluru',bio:'Kiran works with the kitchen team to plan portions and organise the lunch queue.',sample:true},
    {name:'Nisha Thomas',role:'Camp volunteer · Bengaluru',bio:'Nisha welcomes families at the registration desk and helps older visitors find their way around.',sample:true}
  ],
  profile: [{
    welcome:'Bengaluru, Karnataka · Since 1998',
    heading:'In Bengaluru,', emphasis:'since 1998.',
    intro:'Sometimes a lesson starts with a slate, a piece of chalk and someone willing to sit beside a child.',
    about:'That kind of personal attention is at the heart of Sanjeevini Charitable Trust. We bring neighbours, volunteers and donors together to help families in Karnataka with learning, health and food.',
    phone:'+91 98807 98085', email:'sanjeevinicharitabletrusts@gmail.com',
    contact:'Want to give your time, ask about the next camp or find support for a family? Get in touch with our Bengaluru team.',
    appeal:'Your contribution helps provide learning materials, medical supplies and community meals.'
  }],
  trustees: [
    {
        "email": "president@sanjeevinicharitabletrust.in",
        "image": "hmvijaykumar",
        "name": "Vijay Kumar HM",
        "role": "President"
    },
    {
        "email": "secretary@sanjeevinicharitabletrust.in",
        "image": "malleswari",
        "name": "Vangavolu Nagamalleswari",
        "role": "General Secretary"
    },
    {
        "email": "treasurer@sanjeevinicharitabletrust.in",
        "image": "radha",
        "name": "Anuradha P",
        "role": "Treasurer"
    },
    {
        "email": "trustee@sanjeevinicharitabletrust.in",
        "image": "pranay",
        "name": "Pranay Karthik Vangavolu",
        "role": "Trustee"
    }
],
  programmes: [
    {title:'Education',text:'Children get time with volunteers to practise reading and writing, along with supplies for school.',action:'Help with learning'},
    {title:'Healthcare',text:'Free medical camps bring check-ups and preventive health advice closer to families.',action:'Help at a camp'},
    {title:'Community meals',text:'Volunteers prepare and serve food, bringing children and neighbours together for a shared meal.',action:'Help serve meals'}
  ],
  documents: [
    {title: 'Trust registration certificate', category: 'Registration', description: 'Request a copy of the trust’s registration record.', file: ''},
    {title: '12A / 12AB certificate', category: 'Registration', description: 'Ask for the current income tax registration details.', file: ''},
    {title: '80G certificate', category: 'Registration', description: 'Check the approval period with the trust before claiming a deduction.', file: ''},
    {title: 'FCRA status', category: 'Registration', description: 'Ask the trust about its current status before making a foreign contribution.', file: ''},
    {title: 'Audited accounts', category: 'Reports', description: 'Request the available statements for a financial year.', file: ''},
    {title: 'Annual report', category: 'Reports', description: 'Ask for the latest available activity report.', file: ''}
  ],
  quotes: [
    {name: 'Priya Venkatesh', role: 'Education programme beneficiary', quote: 'When my family was going through financial hardship, Sanjeevini Trust’s education support program ensured my children could continue their schooling.', source:'Previous trust website'},
    {name: 'Arjun Mehta', role: 'Community member', quote: 'From organizing regular health camps to supporting education initiatives, they’ve created a support system that truly works.', source:'Previous trust website'},
    {name: 'Lakshmi Subramaniam', role: 'Donor', quote: 'Their regular updates and transparent reporting give me confidence that my contributions are making a real difference in people’s lives.', source:'Previous trust website'},
    {name: 'Dr. Rajesh Kumar Sharma', role: 'Healthcare partner', quote: 'Working with Sanjeevini Charitable Trust has been incredibly fulfilling.', source:'Previous trust website'},
    {name: 'Arun Patel', role: 'Volunteer coordinator', quote: 'The way they mobilize community resources and engage people in meaningful activities is commendable.', source:'Previous trust website'}
  ],
  events: [
    {id:'sunday-breakfast',album:'Community meals',title:'Sunday breakfast service',location:'Jayanagar, Bengaluru',date:'2027-01-17T08:00',details:'Help set tables, serve breakfast and pack food for neighbours who cannot attend. Please arrive fifteen minutes early for a briefing.',sample:true},
    {id:'read-together',album:'Reading circle',title:'Read together',location:'Kuvempunagar, Mysuru',date:'2027-02-06T10:30',details:'Bring a favourite Kannada or English storybook for a morning of reading in small groups, followed by a bookmark-making workshop.',sample:true},
    {id:'community-health',title:'Community health camp',location:'Vidyanagar, Hubballi',date:'2027-03-14T09:00',details:'Volunteers can help families find the right desk, manage the queue and distribute drinking water.',sample:true}
  ],
  statisticsNote: 'Historical figures from the trust’s previous website. The reporting period was not specified.',
  stories: [
    {
      image:'meadow', title: 'Rooted in care.',
      emphasis: 'Growing hope.',
      description: 'Sanjeevini Charitable Trust supports children and families in Karnataka through education, healthcare and shared meals.'
    },
    {
      image:'learning', title: 'Time to learn.',
      emphasis: 'Room to grow.',
      description: 'A slate, a piece of chalk and someone to practise with. Give a little of your time to help children read and write.'
    },
    {
      image:'meals', title: 'A shared meal.',
      emphasis: 'A closer community.',
      description: 'Many hands go into making a meal. Join our volunteers in preparing and serving food for local families.'
    }
  ],
  locations: [
    {
      city:'Bengaluru',x:33,y:78,sample:false,title: 'Health camps in Bengaluru',
      text: 'The Bengaluru programme includes free medical check-ups and sessions on preventive healthcare. Volunteers can help welcome families and organise the day.'
    },
    {
      city:'Mysuru',x:29.5,y:80.3,sample:false,title: 'Education in Mysuru',
      text: 'The trust’s Mysuru listing focuses on a workshop about education in rural schools. Ask the team about opportunities to support learners and teachers.'
    },
    {city:'Hubballi',x:26,y:70,sample:true,title:'Neighbourhood health desk',text:'At a weekend screening day, 12 volunteers helped 86 residents register for check-ups and arrange follow-up visits.'},
    {city:'Hyderabad',x:36,y:63.5,sample:true,title:'A lending library',text:'Families pooled 240 children’s books for two rotating library shelves. Volunteers swap the collections every month.'},
    {city:'Pune',x:22.5,y:60,sample:true,title:'Breakfast before school',text:'A neighbourhood kitchen prepared 450 breakfasts during a week of morning revision classes.'},
    {city:'Jaipur',x:29,y:33.5,sample:true,title:'School kits for a new term',text:'Volunteers bundled notebooks and pencils into 120 school kits and held a stationery exchange for families.'}
  ],
  statistics: [
    ['500+', 'Participants'],
    ['20+', 'Events'],
    ['14', 'Sponsors']
  ],
  posts: [
    {
      category: 'Event highlights',
      sample: true,
      image: 'meals', album:'Community meals',
      title: 'A meal served on banana leaves',
      intro: 'Behind a shared lunch is a team that starts work long before the first plate is filled.',
      body: [
        'The first job was finding a cool place to sit. Volunteers spread blue mats in the shade and laid out fresh banana leaves in two rows. By the time the rice was ready, the children had already found seats beside their friends.',
        'One team carried the food, another poured water and a third checked who wanted seconds. A volunteer sat at the end of each row to help younger children settle in.',
        'For someone volunteering for the first time, serving water was an easy way to join in. By the end of lunch, the last few volunteers were washing the serving vessels and folding the mats together.'
      ]
    },
    {
      category: 'Blog',
      sample: true,
      image: 'learning', album:'Reading circle',
      title: 'What can you teach with one slate?',
      intro: 'Three simple ways to make a reading session feel like a game.',
      body: [
        'Start with a sound. Ask a child to name something they can see, then say the first sound slowly together. Draw its letter on the slate and let them trace it with a finger.',
        'Next, swap places. Give the child the chalk and ask them to teach you a letter. Let them pick a word in the language they use at home. Having the chance to be the teacher can make a shy learner want another turn.',
        'Finish with a drawing. Ask the child to sketch the word and tell a tiny story about it. Before wiping the slate clean, ask which part they would like to try again next time.'
      ]
    },
    {
      category: 'Event highlights',
      sample: true,
      image: 'gathering',
      title: 'A celebration around the rangoli',
      intro: 'Flowers, lamps and a courtyard brought neighbours together for an evening of celebration.',
      body: [
        'The courtyard filled up slowly. A few people marked out the centre of the rangoli while others sorted flowers by colour. Children took turns adding petals to the outer edge.',
        'As the lamps came out, everyone stepped back to see the pattern as a whole. Some families had come together, while others met for the first time over a tray of flowers.',
        'The most useful invitation of the evening was a simple one. Would you like to help finish this corner? It gave even the newest arrivals a place in the circle.'
      ]
    }
  ],
  photos: [
    ['children', 'Children and volunteers together', 'Community meals'],
    ['meals', 'Sharing a meal on banana leaves', 'Community meals'],
    ['learning', 'A writing lesson on a slate', 'Reading circle'],
    ['gathering', 'A gathering around a flower rangoli', 'Community meals'],
    ['distribution', 'Volunteers unloading supplies', 'Supplies drive'],
    ['circle', 'An evening gathering by lamplight', 'Community meals'],
    ['hall', 'A community event for children', 'Reading circle'],
    ['meeting', 'A meeting with community representatives', 'Supplies drive']
  ]
};
