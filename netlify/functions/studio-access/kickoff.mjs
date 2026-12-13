// Written from for/_src/kickoff.json by for/_src/build.py. Edit it there.
export default {
 "id": "kickoff",
 "title": "Founding creator kickoff",
 "intro": "Fill this out before our kickoff call. It takes about 10 minutes. Short answers are perfect. If a question doesn't fit you, skip it. Your answers save as you type, so you can stop and come back.",
 "sections": [
  {
   "id": "you",
   "title": "You and your goal",
   "qs": [
    {
     "id": "channel",
     "q": "Your name and channel link",
     "type": "short"
    },
    {
     "id": "q2",
     "q": "What does \"full time\" look like for you in 2027?",
     "hint": "Example: $5K a month, quitting my job, funding my tour season.",
     "type": "long"
    },
    {
     "id": "q3",
     "q": "What would make this first 30 days a win for you?",
     "type": "long"
    },
    {
     "id": "q4",
     "q": "How many hours a week can you give the channel, and who helps you?",
     "hint": "Editor, filmer, friends, nobody yet. Add your editor's email if you have one.",
     "type": "short"
    }
   ]
  },
  {
   "id": "viewers",
   "title": "Your viewers",
   "qs": [
    {
     "id": "q6",
     "q": "Who is your typical viewer, and why do they watch you?",
     "hint": "Age, golf level, what they say in your comments.",
     "type": "long"
    },
    {
     "id": "q9",
     "q": "Who do you WANT to reach that you aren't reaching yet?",
     "type": "long"
    }
   ]
  },
  {
   "id": "brand",
   "title": "Brand and look",
   "sub": "For your logo, colors and graphics.",
   "qs": [
    {
     "id": "q11",
     "q": "3 words that describe you on camera, and 3 you never want the channel to feel like",
     "type": "short"
    },
    {
     "id": "q16",
     "q": "Do you have a logo now?",
     "type": "choice",
     "opts": [
      "Keep it",
      "Refresh it",
      "Start fresh",
      "I don't have one"
     ]
    },
    {
     "id": "q19",
     "q": "Pick the feel you want (one or two)",
     "type": "multi",
     "max": 2,
     "opts": [
      "Clean and premium",
      "Bold and loud",
      "Fun and playful",
      "Gritty and real",
      "Classic golf"
     ],
     "other": true
    },
    {
     "id": "q17",
     "q": "Colors you love or avoid, and 2 to 3 accounts whose look you like",
     "hint": "Golf or not. Partner brand rules too, if you have any.",
     "type": "long"
    }
   ]
  },
  {
   "id": "content",
   "title": "Content",
   "qs": [
    {
     "id": "q24",
     "q": "Any series idea, and big moments in the next 90 days?",
     "hint": "Even a rough name. Tournaments, trips, collabs, Q School.",
     "type": "long"
    },
    {
     "id": "q27",
     "q": "How often can you realistically post long videos? Shorts?",
     "type": "short"
    }
   ]
  },
  {
   "id": "money",
   "title": "Money",
   "sub": "Ranges are fine. This stays between us.",
   "qs": [
    {
     "id": "q28",
     "q": "What does the channel earn now per month, and any sponsor deals so far?",
     "type": "long"
    },
    {
     "id": "q30",
     "q": "Brands you'd love to work with, and any you'd never promote",
     "type": "long"
    },
    {
     "id": "q32",
     "q": "Would you consider any of these?",
     "type": "multi",
     "opts": [
      "Membership",
      "Merch",
      "A digital product",
      "Coaching or lessons",
      "A newsletter"
     ]
    }
   ]
  },
  {
   "id": "access",
   "title": "Access",
   "qs": [
    {
     "id": "yt_viewer",
     "q": "Add me as a Viewer in YouTube Studio (Settings, Permissions). I can see your real click rate and watch time, but can't change or post anything.",
     "type": "choice",
     "opts": [
      "Done",
      "Let's do it on the call"
     ]
    }
   ]
  }
 ],
 "uploads": {
  "title": "Your files",
  "lead": "Drop anything you have here. It goes straight to your private folder in my Google Drive. Big video files are fine.",
  "checklist": [
   "Logo files (any format you have)",
   "Fonts or colors you already use",
   "5 to 10 photos of you, good light, face clear",
   "Brand assets from partners (logos, guidelines)",
   "Your current sponsor deck or media kit",
   "2 to 3 raw clips for your intro or graphics (optional)"
  ],
  "link_q": "Or paste a Google Drive or Dropbox folder link"
 },
 "outro": "Thanks! Bring any questions to the call. We'll spend 15 minutes on you and your brand, then 30 minutes on your series plan."
};
