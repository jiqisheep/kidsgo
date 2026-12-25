CREATE TABLE IF NOT EXISTS ratings (
  activity TEXT NOT NULL,
  receipt TEXT NOT NULL,
  stars INTEGER NOT NULL CHECK (stars BETWEEN 1 AND 5),
  title TEXT NOT NULL,
  venue TEXT NOT NULL,
  PRIMARY KEY (activity, receipt)
) WITHOUT ROWID;
