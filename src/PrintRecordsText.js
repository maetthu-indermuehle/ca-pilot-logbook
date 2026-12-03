/**
 * Reference texts printed on the records pages: the personal log rules of the
 * CARs and the definitions and rounding table of the AIM. They are law and
 * official guidance, so they are copied from the sources below, not written
 * from memory and not taken from a photo of the paper logbook. When a source
 * changes, compare it with the text here and update both the text and the
 * "checked" date.
 *
 * This file only defines constants; nothing runs at load time.
 */

/**
 * Canadian Aviation Regulations (SOR/96-433), section 401.08, Personal Logs.
 * Source: https://laws-lois.justice.gc.ca/eng/regulations/SOR-96-433/section-401.08.html
 * (regulations current to 2026-11-12, last amended 2026-06-17, amendment
 * note SOR/2001-49, s. 7). Text checked 2026-11-30. U+2019 is the typographic
 * apostrophe of the source.
 *
 * Paragraphs have an `indent` of 0 or 1, as in the regulation.
 */
const PRINT_TEXT_CAR_40108 = {
  title: 'Personal Logs: CARs 401.08',
  source: 'Source: Canadian Aviation Regulations (SOR/96-433), section 401.08, current to 2026-11-12.',
  paragraphs: [
    { indent: 0, text: '401.08 (1) Every applicant for, and every holder of, a flight crew permit, licence or rating shall maintain a personal log in accordance with subsection (2) and with the personnel licensing standards for the documentation of' },
    { indent: 1, text: '(a) experience acquired in respect of the issuance of the flight crew permit, licence or rating; and' },
    { indent: 1, text: '(b) recency.' },
    { indent: 0, text: '(2) A personal log that is maintained for the purposes referred to in paragraphs (1)(a) and (b) shall contain the holder’s name and the following information in respect of each flight:' },
    { indent: 1, text: '(a) the date of the flight;' },
    { indent: 1, text: '(b) the type of aircraft and its registration mark;' },
    { indent: 1, text: '(c) the flight crew position in which the holder acted;' },
    { indent: 1, text: '(d) the flight conditions with respect to day, night, VFR and IFR;' },
    { indent: 1, text: '(e) in the case of a flight in an aeroplane or helicopter, the place of departure and the place of arrival;' },
    { indent: 1, text: '(f) in the case of a flight in an aeroplane, all of the intermediate take-offs and landings;' },
    { indent: 1, text: '(g) the flight time;' },
    { indent: 1, text: '(h) in the case of a flight in a glider, the method of launch used for the flight; and' },
    { indent: 1, text: '(i) in the case of a flight in a balloon, the method of inflation used for the flight.' },
    { indent: 0, text: '(3) No person shall make an entry in a personal log unless the person' },
    { indent: 1, text: '(a) is the holder of the log; or' },
    { indent: 1, text: '(b) has been authorized to make the entry by the holder of the log.' },
  ],
};

/**
 * Transport Canada Aeronautical Information Manual (TC AIM, TP 14371E), AIR
 * chapter, section 4.1 and Table 4.1, effective March 19, 2026.
 * Source: https://tc.canada.ca/sites/default/files/2026-03/aim-2026-1_air_en.pdf
 * Text and table checked 2026-11-30. The table ranges are minutes and the
 * values tenths of an hour: the nearest tenth, a half (3, 9, 15, ...) rounding up.
 */
const PRINT_TEXT_AIM_41 = {
  title: 'Air Time and Flight Time',
  reference: 'Reference: AIM Transport Canada, TP 14371, AIR 4.1',
  paragraphs: [
    { indent: 0, text: 'Air Time is the period of time commencing when the aircraft leaves the supporting surface and terminating when it touches the supporting surface at the next point of landing.' },
    { indent: 0, text: 'Flight Time is the total time from the moment an aircraft first moves under its own power for the purpose of taking off until the moment it comes to rest at the end of the flight. This should be recorded in all Pilot Log Books.' },
    { indent: 0, text: 'NOTE: Air Time and Flight Time should be recorded to the nearest 5 minutes, or to the nearest 6 minutes when using the decimal system as follows:' },
  ],
  tableTitle: 'Rounding of Air Time and Flight Time (AIM Table 4.1)',
  tableHeader: ['Minutes', 'Hours'],
  table: [
    ['0 to 2', '.0'], ['3 to 8', '.1'], ['9 to 14', '.2'], ['15 to 20', '.3'], ['21 to 26', '.4'], ['27 to 32', '.5'],
    ['33 to 38', '.6'], ['39 to 44', '.7'], ['45 to 50', '.8'], ['51 to 56', '.9'], ['57 to 60', '1.0'],
  ],
  source: 'Source: TC AIM (TP 14371E), AIR 4.1 and Table 4.1, effective March 19, 2026.',
};
