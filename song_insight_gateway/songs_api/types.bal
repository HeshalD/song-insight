
public type Mood record {|
    decimal energy;
    decimal valence;
    string label;
|};

// The ML service sends explicit nulls for unrecognized songs or a failed
// summary, so these fields must accept () as well as being optional.
public type SongInsight record {|
    boolean recognized;
    string? title?;
    string? artist?;
    string? album?;
    int? year?;
    string genre;
    decimal bpm;
    string 'key;
    Mood mood;
    string? summary?;
|};
