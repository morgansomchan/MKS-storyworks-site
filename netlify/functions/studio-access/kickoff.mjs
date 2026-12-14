// Written from for/_src/kickoff.json by for/_src/build.py. Edit it there.
export default {
 "id": "kickoff",
 "title": "Founding creator kickoff",
 "intro": "Nice! Before I can get started, I need some info from you. Take your time and be as detailed as possible. Your answers save as you type, so you can stop and come back anytime.",
 "sections": [
  {
   "id": "you",
   "title": "You and your goal",
   "qs": [
    {
     "id": "q2",
     "q": "What does success look like for you in 2027?",
     "hint": "Example: $5K a month, quitting my job, funding my tour season, 100K subscribers.",
     "type": "long"
    },
    {
     "id": "q3",
     "q": "What would I need to accomplish in the first 30 days to exceed your expectations?",
     "type": "long"
    },
    {
     "id": "q4",
     "q": "Who helps you make videos (editor, filmer), and how often can you realistically post?",
     "hint": "Long videos and Shorts per month. Add your editor's email if you have one.",
     "type": "short"
    }
   ]
  },
  {
   "id": "viewers",
   "title": "Your viewers",
   "qs": [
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
     "q": "Sponsor deals so far: which brand, what you made for them, and roughly what they paid",
     "type": "long",
     "hint": "Gifted products count too. Your YouTube earnings come in when you connect YouTube."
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
     "q": "Tap \"Connect YouTube\" on your page and sign in with your channel account. It lets me see your real click rate, watch time and earnings, and I can never change or post anything.",
     "type": "choice",
     "opts": [
      "Done",
      "Later"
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
 "outro": "Thanks! I'll go through everything and message you with next steps."
};
