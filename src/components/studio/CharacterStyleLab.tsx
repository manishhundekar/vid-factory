"use client";

import { useState } from "react";
import { Plus, Trash2, Upload } from "lucide-react";
import {
  CharacterProfile,
  VIDEO_STYLE_PRESETS,
  VideoStylePreset,
} from "@/lib/creativeCatalog";

interface CharacterStyleLabProps {
  characters: CharacterProfile[];
  onSaveCharacters: (next: CharacterProfile[]) => Promise<void>;
  onUploadCharacterRef: (file: File, charId: string) => Promise<void>;
  onSelectStyleForDirector: (style: VideoStylePreset, loadSampleTopic?: boolean) => void;
  savingCharacters: boolean;
}

const ACCENT_PALETTE = ["#0e7490", "#d97706", "#be123c", "#15803d", "#4338ca"];

export function CharacterStyleLab({
  characters,
  onSaveCharacters,
  onUploadCharacterRef,
  onSelectStyleForDirector,
  savingCharacters,
}: CharacterStyleLabProps) {
  const [name, setName] = useState("");
  const [style, setStyle] = useState<CharacterProfile["style"]>("3D Cartoon");
  const [dna, setDna] = useState("");
  const [voiceHint, setVoiceHint] = useState("Hindi Energetic (hm_omega)");
  const [formMsg, setFormMsg] = useState("");

  async function handleCreateCharacter(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || dna.trim().length < 8) {
      setFormMsg("Enter a name and at least 8 characters describing the character look.");
      return;
    }
    setFormMsg("");
    const newChar: CharacterProfile = {
      id: `char_${Date.now().toString(36)}`,
      name: name.trim(),
      style,
      dna: dna.trim(),
      voiceHint,
      accentColor: ACCENT_PALETTE[characters.length % ACCENT_PALETTE.length],
      createdAt: new Date().toISOString(),
    };
    const next = [...characters, newChar];
    await onSaveCharacters(next);
    setName("");
    setDna("");
    setFormMsg(`Saved "${newChar.name}" to your Cast Bible.`);
  }

  async function handleDeleteCharacter(id: string) {
    const next = characters.filter((c) => c.id !== id);
    await onSaveCharacters(next);
  }

  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-6 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-white/[0.07]">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white">
            Character Cast Studio &amp; Flexible Video Styles
          </h1>
          <p className="text-xs sm:text-sm text-[#a1a7b3] mt-1 max-w-3xl">
            Build reusable Realistic Human presenters, 3D Pixar-style cartoon
            characters, or 2D Indian comic / anime casts. Tagged characters lock
            their exact DNA into every scene prompt automatically.
          </p>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#6b7280]">
          {characters.length} saved characters · R2 + local sync
        </span>
      </div>

      {/* Top Split: Cast Bible + Create Character Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-panel border border-white/[0.07] rounded-lg p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-white">
              Your Saved Cast Bible
            </h2>
            <span className="text-xs text-[#6b7280]">
              Tag characters per scene in Director
            </span>
          </div>

          {characters.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#a1a7b3] border border-dashed border-white/10 rounded-lg">
              No characters yet. Create your first realistic human or cartoon
              character on the right.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {characters.map((ch) => (
                <div
                  key={ch.id}
                  className="bg-canvas border border-white/[0.08] rounded-lg p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-10 h-10 rounded-lg flex items-center justify-center font-display font-extrabold text-sm text-white shrink-0"
                          style={{ backgroundColor: ch.accentColor || "#d97706" }}
                        >
                          {ch.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="font-display font-bold text-sm text-white truncate">
                            {ch.name}
                          </div>
                          <div className="text-[11px] text-[#6b7280] truncate">
                            {ch.style} · {ch.voiceHint}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCharacter(ch.id)}
                        title="Delete character"
                        className="p-1.5 rounded text-[#6b7280] hover:text-red-400 hover:bg-red-500/10 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-[#a1a7b3] leading-relaxed">
                      {ch.dna}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px]">
                    <span className="text-[#6b7280] truncate">
                      {ch.refImageKey
                        ? `Ref cached: ${ch.refImageKey.split("/").pop()}`
                        : "No reference PNG yet"}
                    </span>
                    <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-surface border border-white/10 hover:border-tungsten/50 text-white font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors">
                      <Upload className="w-3 h-3" /> Ref PNG
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void onUploadCharacterRef(f, ch.id);
                        }}
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Create New Character Form */}
        <form
          onSubmit={handleCreateCharacter}
          className="lg:col-span-5 bg-panel border border-white/[0.07] rounded-lg p-5 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-white">
            Create New Character
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Character Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Chintu, Dr. Kavya, Robo-K"
                className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
                Character Style
              </label>
              <select
                value={style}
                onChange={(e) =>
                  setStyle(e.target.value as CharacterProfile["style"])
                }
                className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
              >
                <option value="3D Cartoon">3D Cartoon (Pixar / Blender)</option>
                <option value="2D Cartoon / Anime">
                  2D Cartoon / Indian Comic
                </option>
                <option value="Realistic Human">
                  Realistic Human / Presenter
                </option>
                <option value="Photorealistic Cinema">
                  Photorealistic Cinema Actor
                </option>
                <option value="Custom">Custom World Style</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
              Character DNA (Face, Age, Hair, Outfit, Lighting Lock)
            </label>
            <textarea
              rows={4}
              value={dna}
              onChange={(e) => setDna(e.target.value)}
              placeholder="e.g. Cheerful 10-year-old Indian 3D cartoon boy, curly black hair, round dark glasses, saffron hoodie, big expressive eyes, blue sneakers, Pixar lighting"
              className="w-full rounded-md bg-inputbg border border-white/15 p-3 text-xs text-white placeholder:text-[#6b7280] focus:outline-none focus:border-tungsten leading-relaxed"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#a1a7b3] mb-1.5">
              Voice Persona Note
            </label>
            <select
              value={voiceHint}
              onChange={(e) => setVoiceHint(e.target.value)}
              className="w-full rounded-md bg-inputbg border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-tungsten"
            >
              <option value="Hindi Energetic (hm_omega)">
                Hindi Male Anchor (hm_omega)
              </option>
              <option value="Hindi Deep Narrator (hm_psi)">
                Hindi Deep Narrator (hm_psi)
              </option>
              <option value="Hindi Crisp Female (hf_alpha)">
                Hindi Crisp Female (hf_alpha)
              </option>
              <option value="Hindi Expressive (hf_beta)">
                Hindi Expressive (hf_beta)
              </option>
              <option value="Kannada Indic Narrator">
                Kannada Indic TTS Narrator
              </option>
            </select>
          </div>

          {formMsg && (
            <p className="text-xs text-emerald-400">{formMsg}</p>
          )}

          <button
            type="submit"
            disabled={savingCharacters}
            className="w-full py-2.5 rounded-md bg-tungsten hover:bg-tungsten-hover text-xs font-display font-bold text-tungsten-ink flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            {savingCharacters ? "Saving..." : "Save Character to Cast Bible"}
          </button>
        </form>
      </div>

      {/* 6 Flexible Visual Style Templates */}
      <section className="space-y-3.5">
        <div>
          <h2 className="font-display text-base font-bold text-white">
            Flexible Video Worlds &amp; Templates
          </h2>
          <p className="text-xs text-[#a1a7b3] mt-0.5">
            Switch worlds per video or write your own custom art direction—never
            locked to a single news template.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {VIDEO_STYLE_PRESETS.map((preset, idx) => (
            <div
              key={preset.id}
              className="bg-panel border border-white/[0.07] rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="font-display font-bold text-sm text-white">
                  0{idx + 1}. {preset.label}
                </div>
                <p className="text-xs text-[#a1a7b3] leading-relaxed">
                  {preset.description}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 pt-3 border-t border-white/[0.06]">
                <span className="text-[11px] text-[#6b7280] truncate">
                  {preset.bestFor}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSelectStyleForDirector(preset.id, true)}
                    className="px-2.5 py-1.5 rounded bg-surface border border-white/10 hover:border-tungsten/60 text-[11px] font-medium text-white transition-colors whitespace-nowrap"
                  >
                    Try Sample
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectStyleForDirector(preset.id, false)}
                    className="px-2.5 py-1.5 rounded bg-tungsten hover:bg-tungsten-hover text-[11px] font-display font-bold text-tungsten-ink transition-colors whitespace-nowrap"
                  >
                    Use Mode
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
