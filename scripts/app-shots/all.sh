#!/bin/zsh
# Takes again every screen krovvi.com shows, in one run of about fifteen minutes, then sizes and cuts them.
#
#   zsh scripts/app-shots/all.sh                 everything, into ~/.krovvi/site19/raw, then public/app/purple
#   UDID=<simulator> RAW=<folder> THEME=ocean zsh scripts/app-shots/all.sh      another colour, into public/app/ocean
#   ONLY=shop zsh scripts/app-shots/all.sh       the shopping screens alone, then cut
#   PART=days,hero zsh scripts/app-shots/all.sh   only those parts (days, hero, heroin, friend, voice, home, cards, pages,
#                                                 games;
#                                                 chats is days, hero, friend, voice and home), the warm-up scene first
#
# Before it: a simulator booted with the Krovvi development build, opened on a Metro that serves an app worktree at
# today's main holding this folder's lab-site.tsx as src/app/lab-site.tsx (the bench page; never committed in the app's
# repository), the phone on 24-hour time (defaults write -g AppleICUForce24HourTime -bool YES, then a restart of the
# device: the status bar reads it as the device starts) and the development build's floating button off (defaults
# write com.delvnco.catch8 EXDevMenuShowFloatingActionButton -bool NO). Start the app afresh just before this run: Days
# reads the phone's own date, and a lab-site scene moves the app's clock for as long as it stays open under the pages
# after it.
#
# Each line is one picture or film (take.sh); the names are the ones the page asks for (src/components/home/home.tsx)
# and cut.mjs serves (its USED list). Other colours: take the app to that look first (the shop bench's
# &look=ocean-light: it starts again in it), start it afresh, then run this with THEME=ocean and RAW set to a folder of
# that colour's own. Purple is cut first: the other colours are cut exactly where purple's exchanges were.
#
# 27 November 2026 (the app as it is after release 84): the hero is shorter and stands at the top, and plays in
# (hero-in); three questions answered with a chart or a card (card-month, card-weight, card-weather); a voice note
# answered with a voice note (voice); Home on a new chat (home); and every app's page as the phone opens it, under its
# app's name and switch (page-<app>). page-habits-own and page-todo-own are the same pictures as page-habits and
# page-todo, kept under their old names for the page's code.
set -u
HERE=${0:A:h}
cd "$HERE"
t() { zsh take.sh "$@" 2>&1 | grep -v '^$'; }
R=$(date +%s)
THEME=${THEME:-purple}
PART=${PART:-all}
export RAW=${RAW:-$HOME/.krovvi/site19/raw}
# The apps' pages stand this many weeks before the first day on or after today that the fixtures' weekday falls on
# (lab-site.tsx SHIFT): one, so the pages read as a week that has just been lived.
BACK=${BACK:-1}
part() { [[ $PART == all || ,$PART, == *,$1,* || ( $PART == chats && $1 =~ '^(days|hero|friend|voice|home)$' ) ]]; }
shop() {
  # shopping: a thing asked for in the shops (taller than the screen: its end, then its start), and the wish list's page
  t tall card-shop "lab-site?scene=shop&clock=19:05&run=$R" 8
  t still page-shopping "lab-site?scene=page&kind=wishlist&state=site-kit&back=$BACK" 8
}
if [[ ${ONLY:-} == shop ]]; then
  t still warm "lab-site?scene=card&card=day" 4
  shop
  node cut.mjs --raw "$RAW" --theme "$THEME" --only card-shop,page-shopping
  exit 0
fi

# two scenes unfilmed: the first chat after a start can keep the launcher's light status bar, and the phone takes its
# first visits late while the app is still settling (27 November 2026: the hero came up a guest's, six seconds late)
t still warm "lab-site?scene=card&card=day" 4
t still warm2 "lab-site?scene=card&card=sleep&n=2" 4

if part days; then
  # the real day first: Days, and the tap that opens a day's own page (Days says no clock: the evening's, set here)
  export CLOCK=19:08
  t still warm-days "days-bench?lang=en" 5
  t tapxy days "days-bench?lang=en&r=$R" 200 660 6 7
  unset CLOCK
fi

if part hero; then
  # the hero: its picture, where its three answers sit, each answer's film, and the check-in arriving in steps on the
  # chat as it stood last night (filmed once it stands: the night before alone for eight seconds, then the steps)
  t still hero "lab-site?scene=hero&pick=great&run=${R}h&clock=18:12" 6
  t frame hero-great "answer: it went great"; t frame hero-okay "answer: it was okay"; t frame hero-low "answer: not great, honestly"
  t tap hero-great "lab-site?scene=hero&pick=great&run=${R}g&clock=18:12" "answer: it went great" 7 6
  t tap hero-okay "lab-site?scene=hero&pick=okay&run=${R}o&clock=18:12" "answer: it was okay" 7 6
  t tap hero-low "lab-site?scene=hero&pick=low&run=${R}l&clock=18:12" "answer: not great, honestly" 7 6
fi
if part hero || part heroin; then
  t run hero-in "lab-site?scene=hero&play=1&land=8000&run=${R}i&clock=18:12" 8 1
fi

if part friend; then
  # a friend first, and the day the bank says yes (the ending)
  t ask vent "lab-site?scene=vent&clock=19:24" 11
  t tap checkin "lab-site?scene=checkin&run=${R}c&clock=20:05" "answer: honestly, tired" 8 6
  t ask memory "lab-site?scene=memory&clock=13:05" 12
  t ask news "lab-site?scene=news&clock=18:40" 12
fi
if part friend || part flame; then
  t ask flame "lab-site?scene=day&clock=18:40" 13
fi

if part voice; then
  # their voice message answered with Krovvi's voice note, and the note playing (a silent clip: the film has no sound)
  t tap voice "lab-site?scene=voice&run=$R" "voice note" 7 10
fi

if part home; then
  # Home on a new chat: the name in the middle, the day's starters over the bar
  t still home "lab-site?scene=home&run=$R" 6
fi

if part cards; then
  # just say it: one card under a reply each; three of them move (a step ticked, a glass added, the timer running)
  for c in sleep reading meal fitness money study; do t still "card-$c" "lab-site?scene=card&card=$c" 5; done
  t tapxy card-skin "lab-site?scene=card&card=skin" 244 480 5 5
  t tapxy card-water "lab-site?scene=card&card=water" 153 515 5 5
  t run card-focus "lab-site?scene=card&card=focus" 7 5
  # asked, and answered with a chart or a card of the chat's own: the month's spending, weight against the plan, the week's
  # weather (the donut and the weather card are taller than the screen: taken on their end, then drawn down to their start)
  t tall card-month "lab-site?scene=card&card=month" 6
  t still card-weight "lab-site?scene=card&card=trend" 6
  t tall card-weather "lab-site?scene=card&card=weather" 6
fi

if part pages; then
  # the whole picture: each app as the phone opens it, one person's own things, on a day near today
  t still page-money "lab-site?scene=page&app=money&with=spending:rich-en&back=$BACK" 7
  t still page-food "lab-site?scene=page&app=nutrition&with=food:rich-en,kitchen:rich-en&back=$BACK" 7
  t still page-kitchen "lab-site?scene=page&app=kitchen&with=kitchen:rich-en,food:rich-en&back=$BACK" 7
  t still page-health "lab-site?scene=page&app=health&with=health:rich-en,workout:rich-en,habits:rich-en&back=$BACK" 7
  t still page-fitness "lab-site?scene=page&app=fitness&with=workout:rich-en,health:rich-en,habits:rich-en&back=$BACK" 7
  t still page-habits "lab-site?scene=page&app=habits&with=habits:rich-en,health:rich-en,workout:rich-en&back=$BACK" 7
  t still page-entertainment "lab-site?scene=page&app=watch&with=watchlist:rich-en&back=$BACK" 7
  t still page-study "lab-site?scene=page&app=study&with=study:class-en&back=$BACK" 7
  t still page-todo "lab-site?scene=page&app=todo&with=todo:day-en&back=$BACK" 7
  t still page-library "lab-own?app=library&lang=en" 7
  # the old names the page's code reads, the same pictures
  [[ -s $RAW/page-habits.png ]] && cp "$RAW/page-habits.png" "$RAW/page-habits-own.png"
  [[ -s $RAW/page-todo.png ]] && cp "$RAW/page-todo.png" "$RAW/page-todo-own.png"
  shop
fi

if part games; then
  # it plays: each game in the middle of a round (cut under the phone's bar; a clock all the same)
  export CLOCK=20:30
  for g in chess four five sudoku fleet hunt higher groups trivia countries; do t still "game-$g-mid" "lab-play?scene=$g-mid&run=$R" 6; done
  unset CLOCK
fi

# NOCUT=1 leaves the sizing and cutting for later (node cut.mjs --raw <folder> --theme <colour>)
[[ -n ${NOCUT:-} ]] || node cut.mjs --raw "$RAW" --theme "$THEME"
