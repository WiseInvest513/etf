import {usePublicSnapshot} from '../src/data/usePublicSnapshot.js';
import {CALENDAR_COVERAGE,OFFICIAL_EVENTS,SNAPSHOT_AT,RESEARCH_DATE,EXTRA_NAMES} from './stock-model.js';
import {NAMES} from './stock-content.js';
import {mergeEarningsEvents} from './event-helpers.js';
import {useMemo} from 'react';
import {applyCalendarBackup,calendarEvents,EARNINGS_CALENDAR_API_PATH,mergeCoverage} from './earnings-calendar-model.js';

import backup from '../api/data/earnings-calendar-backup.json';

const ARCHIVE=CALENDAR_COVERAGE.map(day=>({...day,status:day.status==='available'?'stale':'unavailable',lastSuccessAt:day.status==='available'?SNAPSHOT_AT:null}));
const EMPTY=[];
export function useEarningsCalendar(){
  const state=usePublicSnapshot(EARNINGS_CALENDAR_API_PATH,{interval:15*60*1000});
  // Successful empty days also replace old rows. Out-of-window archives keep their real date.
  const incoming=state.data?.coverage||EMPTY;
  const coverage=useMemo(()=>applyCalendarBackup(mergeCoverage(ARCHIVE,incoming),backup),[incoming]);
  const events=useMemo(()=>calendarEvents(coverage,OFFICIAL_EVENTS),[coverage]);
  return {...state,coverage,events};
}
export function useResearchEarnings(){
  const calendar=useEarningsCalendar();
  const researchEvents=useMemo(()=>mergeEarningsEvents(calendar.events).map(event=>({...event,
    checkedOn:event.checkedAt?.slice(0,10)||RESEARCH_DATE,
    searchText:NAMES[event.symbol]||EXTRA_NAMES[event.symbol]||event.name||event.symbol,
  })),[calendar.events]);
  return {...calendar,researchEvents};
}
