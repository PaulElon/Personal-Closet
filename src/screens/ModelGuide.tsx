import { useTitle } from '../app/state';
import { ScreenHeader } from '../components/ui';

// Practical guide to getting a lifelike 3D model of yourself into the app (researched Dec 2026).

export function ModelGuide() {
  useTitle('3D scan guide');
  return (
    <div className="screen">
      <ScreenHeader title="Getting a realistic 3D you" back="/people" />
      <article className="grid max-w-[68ch] gap-8 text-[16px] leading-relaxed">
        <section className="grid gap-2">
          <h2 className="section-title">The quick version</h2>
          <p>
            Have someone walk slowly around you with an iPhone while you stand still in a relaxed A-pose, arms slightly away from your body. Export
            the result as <strong>GLB</strong> and upload it on your person page. Gaussian splats (PLY or SPZ) look even more lifelike but are
            heavier.
          </p>
        </section>

        <section className="grid gap-3">
          <h2 className="section-title">Apps that work well</h2>
          <ul className="grid list-disc gap-2 pl-5">
            <li>
              <strong>Scaniverse</strong> (free). Processes on the phone; exports GLB, USDZ, OBJ and PLY splats. A good first try.
            </li>
            <li>
              <strong>KIRI Engine</strong> (free tier, paid Pro). Photo scanning and Gaussian splats; exports GLB, glTF, USDZ, OBJ, PLY.
            </li>
            <li>
              <strong>Polycam</strong> (paid for most exports). Very polished capture; exports GLB and USDZ among many formats.
            </li>
            <li>
              <strong>in3D</strong> (subscription). Builds a rigged full-body avatar from a short selfie video; exports GLB or USDZ. Easiest if no
              one can scan you.
            </li>
          </ul>
          <p className="meta text-[14.5px]">Ready Player Me shut down in January 2026, so its avatars can no longer be created.</p>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">Tips for a clean scan</h2>
          <ul className="grid list-disc gap-1.5 pl-5">
            <li>Even, soft light. Overcast daylight or a bright room without harsh shadows.</li>
            <li>Fitted, matte, non-black clothes scan best. Avoid shiny fabrics and very fine patterns.</li>
            <li>Stay completely still for a minute or two; keep your eyes on one spot.</li>
            <li>The scanner circles twice: once at chest height, once lower looking up. Then a pass over the head.</li>
            <li>Tie long hair back or keep it tidy; flyaways turn into noise.</li>
          </ul>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">Keep it smooth on iPhone</h2>
          <p>
            Scans can be hundreds of megabytes. Under about 50 MB with textures at 2048 px loads quickly. On a computer with Node.js installed you
            can shrink a GLB in one command:
          </p>
          <pre className="overflow-x-auto rounded-xl bg-[var(--color-surface)] p-4 text-[13px]">
            npx @gltf-transform/cli optimize scan.glb scan-small.glb --texture-compress webp --texture-size 2048
          </pre>
          <p className="meta text-[14.5px]">
            If a model appears lying down or facing away, use Stand upright and Face forward on the person page.
          </p>
        </section>

        <section className="grid gap-2">
          <h2 className="section-title">What the 3D view does today</h2>
          <p>
            Your model stands in the mirror next to the outfit you build, so you can see yourself and the pieces together. Draping the photographed
            clothes onto the 3D body isn’t possible yet from photos alone; it’s on the roadmap as an AI try-on feature.
          </p>
        </section>
      </article>
    </div>
  );
}
