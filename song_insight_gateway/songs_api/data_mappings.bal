
function toSongResult(SongInsight ml) returns SongResult => {
    song: {title: ml?.title, artist: ml?.artist, album: ml?.album, year: ml?.year},
    recognized: ml.recognized,
    audio: {tempoBpm: ml.bpm, 'key: ml.'key, genre: ml.genre, energy: ml.mood.energy, valence: ml.mood.valence, mood: ml.mood.label}, summary: ml?.summary
};
