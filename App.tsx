import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TouchableOpacity,
  Animated,
  Platform,
  Dimensions,
} from 'react-native';
import { Audio } from 'expo-av';
import { StatusBar } from 'expo-status-bar';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const METER_WIDTH = SCREEN_WIDTH - 48;

interface DbLevel {
  label: string;
  color: string;
  description: string;
  minDb: number;
}

const DB_LEVELS: DbLevel[] = [
  { label: 'Sessiz',     color: '#00e676', description: 'Kütüphane, ıssız doğa',     minDb: 0  },
  { label: 'Normal',     color: '#69f0ae', description: 'Ev içi, fısıltı',            minDb: 30 },
  { label: 'Orta',       color: '#ffff00', description: 'Ofis ortamı, sohbet',        minDb: 50 },
  { label: 'Yüksek',     color: '#ffa726', description: 'Trafik, restoran',           minDb: 70 },
  { label: 'Tehlikeli',  color: '#ef5350', description: 'Konser, inşaat alanı',       minDb: 85 },
  { label: 'Çok Tehlikeli', color: '#b71c1c', description: 'Motor, patlama yakını', minDb: 100 },
];

function getLevel(db: number): DbLevel {
  for (let i = DB_LEVELS.length - 1; i >= 0; i--) {
    if (db >= DB_LEVELS[i].minDb) return DB_LEVELS[i];
  }
  return DB_LEVELS[0];
}

// Convert dBFS (expo-av metering, typically -160..0) to approximate SPL dB
function dBFStoSPL(dbfs: number): number {
  // Offset varies per device; ~90 gives realistic 30-100 dB range for most phones
  const spl = dbfs + 90;
  return Math.max(0, Math.min(130, spl));
}

const POLL_INTERVAL = 80; // ms

export default function App() {
  const [isListening, setIsListening] = useState(false);
  const [db, setDb] = useState(0);
  const [peakDb, setPeakDb] = useState(0);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);

  const recordingRef = useRef<Audio.Recording | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const animatedDb = useRef(new Animated.Value(0)).current;
  const peakTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    requestPermission();
    return () => stopListening();
  }, []);

  async function requestPermission() {
    const { granted } = await Audio.requestPermissionsAsync();
    setPermissionGranted(granted);
  }

  const startListening = useCallback(async () => {
    if (!permissionGranted) {
      await requestPermission();
      return;
    }
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
      });
      const { recording } = await Audio.Recording.createAsync(
        {
          ...Audio.RecordingOptionsPresets.HIGH_QUALITY,
          isMeteringEnabled: true,
        },
      );
      recordingRef.current = recording;
      setIsListening(true);
      setPeakDb(0);

      intervalRef.current = setInterval(async () => {
        if (!recordingRef.current) return;
        const status = await recordingRef.current.getStatusAsync();
        if (status.isRecording && status.metering !== undefined) {
          const spl = dBFStoSPL(status.metering);
          setDb(spl);
          setPeakDb((prev) => Math.max(prev, spl));
          Animated.timing(animatedDb, {
            toValue: spl,
            duration: POLL_INTERVAL - 10,
            useNativeDriver: false,
          }).start();
        }
      }, POLL_INTERVAL);
    } catch (e) {
      console.error('Recording error:', e);
    }
  }, [permissionGranted, animatedDb]);

  const stopListening = useCallback(async () => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    if (recordingRef.current) {
      try {
        await recordingRef.current.stopAndUnloadAsync();
      } catch (_) {}
      recordingRef.current = null;
    }
    setIsListening(false);
    setDb(0);
    Animated.timing(animatedDb, {
      toValue: 0,
      duration: 300,
      useNativeDriver: false,
    }).start();
  }, [animatedDb]);

  const toggleListening = useCallback(() => {
    if (isListening) stopListening();
    else startListening();
  }, [isListening, startListening, stopListening]);

  const level = getLevel(db);

  const barWidth = animatedDb.interpolate({
    inputRange: [0, 130],
    outputRange: [0, METER_WIDTH],
    extrapolate: 'clamp',
  });

  const barColor = animatedDb.interpolate({
    inputRange: [0, 30, 50, 70, 85, 100, 130],
    outputRange: ['#00e676', '#69f0ae', '#ffff00', '#ffa726', '#ef5350', '#b71c1c', '#b71c1c'],
  });

  const peakPosition = Math.min((peakDb / 130) * METER_WIDTH, METER_WIDTH - 2);

  if (permissionGranted === false) {
    return (
      <View style={styles.container}>
        <StatusBar style="light" />
        <Text style={styles.permissionText}>Mikrofon izni gereklidir.</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>İzin Ver</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Title */}
      <Text style={styles.title}>dB Metre</Text>
      <Text style={styles.subtitle}>Ses Seviyesi Ölçer</Text>

      {/* Main dB Display */}
      <View style={styles.dbDisplay}>
        <Animated.Text
          style={[
            styles.dbValue,
            { color: isListening ? level.color : '#444' },
          ]}
        >
          {Math.round(db)}
        </Animated.Text>
        <Text style={styles.dbUnit}>dB</Text>
      </View>

      {/* Level Label */}
      <View style={[styles.levelBadge, { borderColor: isListening ? level.color : '#333' }]}>
        <Text style={[styles.levelLabel, { color: isListening ? level.color : '#555' }]}>
          {isListening ? level.label : '—'}
        </Text>
        <Text style={[styles.levelDesc, { color: isListening ? '#aaa' : '#444' }]}>
          {isListening ? level.description : 'Ölçüm başlatılmadı'}
        </Text>
      </View>

      {/* Bar Meter */}
      <View style={styles.barContainer}>
        <View style={[styles.barTrack, { width: METER_WIDTH }]}>
          <Animated.View
            style={[styles.barFill, { width: barWidth, backgroundColor: barColor }]}
          />
          {/* Peak indicator */}
          {peakDb > 0 && (
            <View style={[styles.peakLine, { left: peakPosition }]} />
          )}
        </View>
        {/* Scale labels */}
        <View style={[styles.scaleRow, { width: METER_WIDTH }]}>
          {[0, 30, 50, 70, 85, 100, 130].map((val) => (
            <Text key={val} style={styles.scaleLabel}>
              {val}
            </Text>
          ))}
        </View>
      </View>

      {/* Peak */}
      {peakDb > 0 && (
        <View style={styles.peakRow}>
          <Text style={styles.peakText}>Tepe: </Text>
          <Text style={[styles.peakValue, { color: getLevel(peakDb).color }]}>
            {Math.round(peakDb)} dB
          </Text>
          <TouchableOpacity
            onPress={() => setPeakDb(0)}
            style={styles.resetPeak}
          >
            <Text style={styles.resetPeakText}>Sıfırla</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* dB Scale Reference */}
      <View style={styles.scaleRef}>
        {DB_LEVELS.map((lvl) => (
          <View key={lvl.label} style={styles.scaleRefRow}>
            <View style={[styles.scaleRefDot, { backgroundColor: lvl.color }]} />
            <Text style={styles.scaleRefDb}>{lvl.minDb}+</Text>
            <Text style={styles.scaleRefLabel}>{lvl.label}</Text>
            <Text style={styles.scaleRefDesc}>{lvl.description}</Text>
          </View>
        ))}
      </View>

      {/* Toggle Button */}
      <TouchableOpacity
        style={[
          styles.button,
          isListening ? styles.buttonStop : styles.buttonStart,
        ]}
        onPress={toggleListening}
        activeOpacity={0.8}
      >
        <Text style={styles.buttonText}>
          {isListening ? 'Durdur' : 'Ölçüme Başla'}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0a0a1a',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    paddingTop: Platform.OS === 'ios' ? 60 : 40,
    paddingBottom: 30,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 13,
    color: '#555',
    marginBottom: 24,
    letterSpacing: 1,
  },
  dbDisplay: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 8,
  },
  dbValue: {
    fontSize: 88,
    fontWeight: '900',
    lineHeight: 96,
    fontVariant: ['tabular-nums'],
  },
  dbUnit: {
    fontSize: 28,
    fontWeight: '300',
    color: '#666',
    marginBottom: 14,
    marginLeft: 4,
  },
  levelBadge: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 8,
    alignItems: 'center',
    marginBottom: 28,
    minWidth: 200,
  },
  levelLabel: {
    fontSize: 18,
    fontWeight: '700',
  },
  levelDesc: {
    fontSize: 12,
    marginTop: 2,
  },
  barContainer: {
    alignItems: 'center',
    marginBottom: 12,
  },
  barTrack: {
    height: 14,
    backgroundColor: '#1a1a2e',
    borderRadius: 7,
    overflow: 'hidden',
    position: 'relative',
  },
  barFill: {
    height: '100%',
    borderRadius: 7,
  },
  peakLine: {
    position: 'absolute',
    top: 0,
    width: 2,
    height: '100%',
    backgroundColor: '#fff',
    opacity: 0.8,
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  scaleLabel: {
    fontSize: 9,
    color: '#444',
  },
  peakRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  peakText: {
    color: '#666',
    fontSize: 13,
  },
  peakValue: {
    fontSize: 13,
    fontWeight: '700',
  },
  resetPeak: {
    marginLeft: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
  },
  resetPeakText: {
    color: '#555',
    fontSize: 11,
  },
  scaleRef: {
    width: '100%',
    marginBottom: 28,
    backgroundColor: '#0f0f1e',
    borderRadius: 12,
    padding: 14,
  },
  scaleRefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 5,
  },
  scaleRefDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  scaleRefDb: {
    color: '#777',
    fontSize: 11,
    width: 32,
  },
  scaleRefLabel: {
    color: '#ccc',
    fontSize: 12,
    fontWeight: '600',
    width: 90,
  },
  scaleRefDesc: {
    color: '#555',
    fontSize: 11,
    flex: 1,
  },
  button: {
    paddingHorizontal: 48,
    paddingVertical: 16,
    borderRadius: 50,
    alignItems: 'center',
  },
  buttonStart: {
    backgroundColor: '#1565c0',
  },
  buttonStop: {
    backgroundColor: '#b71c1c',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 1,
  },
  permissionText: {
    color: '#aaa',
    fontSize: 16,
    textAlign: 'center',
    marginBottom: 20,
  },
});
