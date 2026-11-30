import { RoomPlayer } from '../types/vikku';

export type VoiceStatus = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export class WebRTCVoiceManager {
  private localStream: MediaStream | null = null;
  private peers = new Map<string, RTCPeerConnection>();
  private audioElements = new Map<string, HTMLAudioElement>();
  private peerVolumes = new Map<string, number>();
  private analysers = new Map<string, { analyser: AnalyserNode; data: Uint8Array<ArrayBuffer> }>();
  private audioCtx: AudioContext | null = null;
  private vadTimer: number | null = null;

  private micMuted = false;
  private speakerMuted = false;
  private myUid = '';
  private iceServers: RTCIceServer[] = [{ urls: 'stun:stun.l.google.com:19302' }];

  private onSignal: (toUid: string, kind: 'offer' | 'answer' | 'ice', payload: unknown) => void;
  private onSpeakingLevels: (levels: Record<string, number>) => void;
  private onStatusChange: (status: VoiceStatus, errorMsg?: string) => void;

  constructor(opts: {
    onSignal: (toUid: string, kind: 'offer' | 'answer' | 'ice', payload: unknown) => void;
    onSpeakingLevels: (levels: Record<string, number>) => void;
    onStatusChange: (status: VoiceStatus, errorMsg?: string) => void;
  }) {
    this.onSignal = opts.onSignal;
    this.onSpeakingLevels = opts.onSpeakingLevels;
    this.onStatusChange = opts.onStatusChange;
  }

  public async joinVoice(myUid: string, existingPlayers: RoomPlayer[]): Promise<boolean> {
    this.myUid = myUid;
    this.onStatusChange('connecting');

    try {
      const cfgRes = await fetch('/api/webrtc-config');
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        if (Array.isArray(cfg.iceServers) && cfg.iceServers.length > 0) {
          this.iceServers = cfg.iceServers;
        }
      }
    } catch {
      // fallback to default STUN
    }

    try {
      this.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow microphone access in browser settings.'
          : 'Could not access microphone device.';
      this.onStatusChange('error', msg);
      return false;
    }

    this.applyMicMute();
    this.setupAnalyser(myUid, this.localStream);
    this.startVadLoop();
    this.onStatusChange('connected');

    // Deterministic offerer rule: lexicographically smaller UID initiates offer
    for (const p of existingPlayers) {
      if (p.uid !== myUid && p.voiceJoined && myUid < p.uid) {
        await this.createPeerAndOffer(p.uid);
      }
    }
    return true;
  }

  public async handlePeerJoinedVoice(peerUid: string) {
    if (!this.localStream || peerUid === this.myUid) return;
    if (this.myUid < peerUid && !this.peers.has(peerUid)) {
      await this.createPeerAndOffer(peerUid);
    }
  }

  public handlePeerLeftVoice(peerUid: string) {
    const pc = this.peers.get(peerUid);
    if (pc) {
      pc.close();
      this.peers.delete(peerUid);
    }
    const audio = this.audioElements.get(peerUid);
    if (audio) {
      audio.srcObject = null;
      audio.remove();
      this.audioElements.delete(peerUid);
    }
    this.analysers.delete(peerUid);
  }

  public async handleIncomingSignal(
    fromUid: string,
    kind: 'offer' | 'answer' | 'ice',
    payload: unknown
  ) {
    if (!this.localStream) return;
    let pc = this.peers.get(fromUid);

    if (kind === 'offer') {
      if (!pc) pc = this.createPeerConnection(fromUid);
      await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      this.onSignal(fromUid, 'answer', answer);
    } else if (kind === 'answer' && pc) {
      await pc.setRemoteDescription(new RTCSessionDescription(payload as RTCSessionDescriptionInit));
    } else if (kind === 'ice' && pc) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(payload as RTCIceCandidateInit));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }

  private async createPeerAndOffer(peerUid: string) {
    const pc = this.createPeerConnection(peerUid);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.onSignal(peerUid, 'offer', offer);
  }

  private createPeerConnection(peerUid: string): RTCPeerConnection {
    const existing = this.peers.get(peerUid);
    if (existing) {
      existing.close();
    }
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.peers.set(peerUid, pc);

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => pc.addTrack(track, this.localStream!));
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.onSignal(peerUid, 'ice', e.candidate.toJSON());
      }
    };

    pc.ontrack = (e) => {
      const [remoteStream] = e.streams;
      if (!remoteStream) return;
      let audio = this.audioElements.get(peerUid);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        audio.setAttribute('playsinline', 'true');
        this.audioElements.set(peerUid, audio);
      }
      audio.srcObject = remoteStream;
      const vol = this.peerVolumes.get(peerUid) ?? 1;
      audio.volume = this.speakerMuted ? 0 : vol;
      audio.play().catch(() => {});
      this.setupAnalyser(peerUid, remoteStream);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        this.onStatusChange('reconnecting');
        if (this.myUid < peerUid && pc.connectionState === 'failed') {
          pc.restartIce();
        }
      } else if (pc.connectionState === 'connected') {
        this.onStatusChange('connected');
      }
    };

    return pc;
  }

  private setupAnalyser(uid: string, stream: MediaStream) {
    try {
      if (!this.audioCtx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        this.audioCtx = new Ctx();
      }
      if (this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      const source = this.audioCtx.createMediaStreamSource(stream);
      const analyser = this.audioCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const data = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
      this.analysers.set(uid, { analyser, data });
    } catch {
      // ignore AudioContext limitations
    }
  }

  private startVadLoop() {
    if (this.vadTimer !== null) window.clearInterval(this.vadTimer);
    this.vadTimer = window.setInterval(() => {
      const levels: Record<string, number> = {};
      this.analysers.forEach(({ analyser, data }, uid) => {
        if (uid === this.myUid && this.micMuted) {
          levels[uid] = 0;
          return;
        }
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = sum / (data.length * 255);
        levels[uid] = Math.min(1, avg * 3.2);
      });
      this.onSpeakingLevels(levels);
    }, 90);
  }

  public setMicMuted(muted: boolean) {
    this.micMuted = muted;
    this.applyMicMute();
  }

  private applyMicMute() {
    if (!this.localStream) return;
    this.localStream.getAudioTracks().forEach((t) => {
      t.enabled = !this.micMuted;
    });
  }

  public setSpeakerMuted(muted: boolean) {
    this.speakerMuted = muted;
    this.audioElements.forEach((audio, uid) => {
      const vol = this.peerVolumes.get(uid) ?? 1;
      audio.volume = muted ? 0 : vol;
    });
  }

  public setPeerVolume(uid: string, volume: number) {
    const clamped = Math.max(0, Math.min(1, volume));
    this.peerVolumes.set(uid, clamped);
    const audio = this.audioElements.get(uid);
    if (audio) {
      audio.volume = this.speakerMuted ? 0 : clamped;
    }
  }

  public getPeerVolume(uid: string): number {
    return this.peerVolumes.get(uid) ?? 1;
  }

  public leaveVoice() {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    this.peers.forEach((pc) => pc.close());
    this.peers.clear();
    this.audioElements.forEach((a) => {
      a.srcObject = null;
      a.remove();
    });
    this.audioElements.clear();
    this.analysers.clear();
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.onSpeakingLevels({});
    this.onStatusChange('disconnected');
  }
}
