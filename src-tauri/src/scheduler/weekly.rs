use jiff::{civil::Time, tz::{self, AmbiguousOffset, TimeZone}, Timestamp};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
pub struct WeeklySchedule {
    days: Vec<i8>,
    times: Vec<String>,
    time_zone: String,
}

impl WeeklySchedule {
    fn calendar(&self) -> Result<(TimeZone, Vec<Time>), String> {
        if self.days.is_empty() || self.days.len() > 7 || self.days.iter().any(|day| !(1..=7).contains(day)) {
            return Err("Choose one or more weekdays (1 = Monday, 7 = Sunday).".into());
        }
        if self.times.is_empty() || self.times.len() > 1440 {
            return Err("Enter at least one time in HH:MM format.".into());
        }
        let mut times = self.times.iter().map(|time| {
            let bytes = time.as_bytes();
            if bytes.len() != 5 || bytes[2] != b':' || ![0, 1, 3, 4].iter().all(|index| bytes[*index].is_ascii_digit()) {
                return Err("Enter valid times in HH:MM format.");
            }
            time.parse::<Time>().map_err(|_| "Enter valid times in HH:MM format.")
        }).collect::<Result<Vec<_>, _>>()?;
        times.sort_unstable();
        times.dedup();
        let zone = tz::db().get(&self.time_zone).map_err(|_| "Enter a valid IANA time zone, such as Europe/Vienna.")?;
        Ok((zone, times))
    }

    pub fn next_runs(&self, after: u64, count: usize) -> Result<Vec<u64>, String> {
        let (zone, times) = self.calendar()?;
        let cutoff = Timestamp::from_millisecond(i64::try_from(after).map_err(|e| e.to_string())?).map_err(|e| e.to_string())?;
        let mut date = zone.to_datetime(cutoff).date();
        let mut runs = Vec::new();
        for _ in 0..=28 {
            if self.days.contains(&date.weekday().to_monday_one_offset()) {
                for &time in &times {
                    let candidate = zone.to_ambiguous_timestamp(date.to_datetime(time));
                    if matches!(candidate.offset(), AmbiguousOffset::Gap { .. }) { continue; }
                    let candidate = candidate.earlier().map_err(|e| e.to_string())?;
                    if candidate > cutoff {
                        runs.push(u64::try_from(candidate.as_millisecond()).map_err(|e| e.to_string())?);
                        if runs.len() == count { return Ok(runs); }
                    }
                }
            }
            date = date.tomorrow().map_err(|e| e.to_string())?;
        }
        Err("Could not find upcoming runs for this weekly schedule.".into())
    }

    pub fn next_run(&self, after: u64) -> Result<u64, String> {
        Ok(self.next_runs(after, 1)?[0])
    }
}
