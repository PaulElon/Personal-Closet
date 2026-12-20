import type { ReactNode } from 'react';
import { useTitle } from '../app/state';
import { ScreenHeader } from '../components/ui';

// How to get a lifelike 3D model of yourself into the app using only free, no-subscription tools
// (researched Dec 2026; see docs/DECISIONS.md and docs/HANDOFF.md before adding any tool here).

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-semibold underline decoration-[var(--color-brass)] underline-offset-[3px]">
      {children}
    </a>
  );
}

export function ModelGuide() {
  useTitle('3D scan guide');
  return (
    <div className="screen">
      <ScreenHeader title="Getting a realistic 3D you" back="/people" />
      <article className="grid max-w-[68ch] gap-8 text-[16px] leading-relaxed">
        <section className="grid gap-2">
          <h2 className="section-title">The quick version</h2>
          <p>
            Install <strong>Scaniverse</strong> (free) on an iPhone. Stand still in a relaxed A-pose, arms slightly away from your body, while someone
            walks slowly around you scanning. Choose a Gaussian splat for the most lifelike result, export it as <strong>PLY</strong> or{' '}
            <strong>SPZ</strong>, save it to Files, and upload it on your person page. Everything here costs nothing.
          </p>
        </section>

        <section className="grid gap-3">
          <h2 className="section-title">Splat or mesh?</h2>
          <ul className="grid list-disc gap-2 pl-5">
            <li>
              <strong>Gaussian splat</strong> (PLY, SPZ). Looks the most like a photo of you, including hair and fabric. Export SPZ when you can: it is
              about ten times smaller than PLY with no visible loss.
            </li>
            <li>
              <strong>Mesh</strong> (GLB, USDZ). A solid surface with a photo texture. Lighter, crisper edges, and USDZ opens in AR on iPhone and
              iPad. Shown “As scanned” by default so the colors match what the camera saw.
            </li>
          </ul>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">Tips for a clean scan</h2>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>Even, soft light: overcast daylight or a bright room without harsh shadows.</li>
            <li>Fitted, matte, non-black clothes scan best. Avoid shiny fabrics and very fine patterns.</li>
            <li>Stay completely still for a minute or two; keep your eyes on one spot.</li>
            <li>The scanner circles twice, once at chest height and once lower looking up, then passes over the head.</li>
            <li>Tie long hair back or keep it tidy; flyaways turn into noise.</li>
            <li>Stand away from walls and furniture so the scan doesn’t pick them up.</li>
          </ul>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">Clean up a splat (optional)</h2>
          <p>
            <Ext href="https://superspl.at/editor">SuperSplat</Ext> is a free, open-source splat editor that runs in Safari 26 or later on iPad and
            iPhone, or in Chrome and Edge on a computer. Nothing is uploaded unless you choose to publish. Open your PLY or SPZ, select and delete the
            floor and stray specks around you, then export SPZ and upload that here.
          </p>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">The most detail, on a computer</h2>
          <p>Phone scans are limited by what the phone can process. A Windows PC with a graphics card can train a sharper splat, still for free:</p>
          <ol className="grid list-decimal gap-1.5 pl-5">
            <li>Film a slow, steady 4K video circling the person twice (2–3 minutes), or take 150–300 overlapping photos.</li>
            <li>
              Run <Ext href="https://colmap.github.io/">COLMAP</Ext> (free, open source) on the frames to work out where each one was taken.
            </li>
            <li>
              Open the COLMAP folder in <Ext href="https://github.com/ArthurBrussee/brush">Brush</Ext> (free, open source, runs on Windows) and let it
              train. Export the PLY.
            </li>
            <li>Clean it in SuperSplat, export SPZ, and upload it here.</li>
          </ol>
          <p className="meta text-[14.5px]">
            For meshes, <Ext href="https://www.blender.org/">Blender</Ext> (free) can trim, fix and export GLB.
          </p>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">Keep it smooth on iPhone</h2>
          <p>
            Splats load fastest as SPZ. For meshes, under about 50 MB with textures at 2048 px loads quickly. On a computer with Node.js (free)
            installed, one command shrinks a GLB:
          </p>
          <pre className="overflow-x-auto rounded-xl bg-[var(--color-surface)] p-4 text-[13px]">
            npx @gltf-transform/cli optimize scan.glb scan-small.glb --texture-compress webp --texture-size 2048
          </pre>
          <p className="meta text-[14.5px]">
            If a model appears lying down or facing away, use Stand upright and Face forward on the person page. If a mesh looks flat or plasticky,
            switch Lighting between As scanned and Studio light.
          </p>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">What the 3D view does today</h2>
          <p>
            Your model stands in the mirror next to the outfit you build, so you can see yourself and the pieces together. Draping the photographed
            clothes onto the 3D body isn’t possible from photos alone yet; a free try-on that runs on your own computer is on the roadmap.
          </p>
        </section>
      </article>
    </div>
  );
}
