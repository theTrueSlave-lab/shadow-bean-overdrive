$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$renderer = @'
using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;

public static class BeanIconRenderer {
    private static GraphicsPath RoundedRect(float x, float y, float w, float h, float r) {
        GraphicsPath p = new GraphicsPath();
        p.AddArc(x, y, r * 2, r * 2, 180, 90);
        p.AddArc(x + w - r * 2, y, r * 2, r * 2, 270, 90);
        p.AddArc(x + w - r * 2, y + h - r * 2, r * 2, r * 2, 0, 90);
        p.AddArc(x, y + h - r * 2, r * 2, r * 2, 90, 90);
        p.CloseFigure();
        return p;
    }

    private static GraphicsPath BeanPath() {
        GraphicsPath p = new GraphicsPath();
        p.StartFigure();
        p.AddBezier(216, 66, 151, 59, 100, 102, 88, 164);
        p.AddBezier(73, 235, 106, 313, 169, 353, 222, 357);
        p.AddBezier(291, 362, 344, 316, 350, 252, 356, 199);
        p.AddBezier(363, 126, 310, 79, 259, 69, 216, 66);
        p.CloseFigure();
        return p;
    }

    private static GraphicsPath Lens(float x, float y, bool right) {
        GraphicsPath p = new GraphicsPath();
        if (!right) {
            p.StartFigure();
            p.AddBezier(x, y + 8, x + 21, y - 2, x + 61, y - 1, x + 82, y + 5);
            p.AddBezier(x + 75, y + 42, x + 68, y + 48, x + 55, y + 53, x + 48, y + 53);
            p.AddBezier(x + 48, y + 53, x + 17, y + 47, x + 7, y + 36, x + 7, y + 36);
            p.CloseFigure();
        } else {
            p.StartFigure();
            p.AddBezier(x, y + 5, x + 23, y - 2, x + 62, y - 1, x + 82, y + 8);
            p.AddBezier(x + 75, y + 36, x + 65, y + 47, x + 55, y + 52, x + 44, y + 52);
            p.AddBezier(x + 44, y + 52, x + 14, y + 48, x + 7, y + 42, x + 7, y + 42);
            p.CloseFigure();
        }
        return p;
    }

    public static void Render(string filename, int size, bool background, bool round) {
        using (Bitmap bitmap = new Bitmap(size, size, PixelFormat.Format32bppArgb))
        using (Graphics g = Graphics.FromImage(bitmap)) {
            g.Clear(Color.Transparent);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.InterpolationMode = InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.ScaleTransform(size / 432f, size / 432f);

            if (background) {
                using (GraphicsPath backdrop = round ? new GraphicsPath() : RoundedRect(0, 0, 432, 432, 82)) {
                    if (round) backdrop.AddEllipse(5, 5, 422, 422);
                    g.SetClip(backdrop);
                    using (LinearGradientBrush bg = new LinearGradientBrush(new Rectangle(0, 0, 432, 432), Color.FromArgb(255, 34, 48, 42), Color.FromArgb(255, 10, 17, 19), 48f))
                        g.FillRectangle(bg, 0, 0, 432, 432);
                    using (Pen ring = new Pen(Color.FromArgb(48, 207, 231, 191), 2f))
                        g.DrawEllipse(ring, 28, 28, 376, 376);
                    g.ResetClip();
                }
            }

            using (GraphicsPath bean = BeanPath()) {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                using (SolidBrush shadow = new SolidBrush(Color.FromArgb(110, 0, 0, 0)))
                    g.FillEllipse(shadow, 101, 326, 244, 43);
                using (LinearGradientBrush body = new LinearGradientBrush(new Rectangle(82, 68, 279, 290), Color.FromArgb(255, 150, 91, 51), Color.FromArgb(255, 74, 39, 28), 38f))
                    g.FillPath(body, bean);
                using (Pen outline = new Pen(Color.FromArgb(255, 39, 23, 19), 7f))
                    g.DrawPath(outline, bean);

                g.SetClip(bean);
                using (Pen seamShadow = new Pen(Color.FromArgb(190, 49, 26, 20), 12f)) {
                    seamShadow.StartCap = LineCap.Round; seamShadow.EndCap = LineCap.Round;
                    g.DrawBezier(seamShadow, 223, 74, 186, 116, 159, 154, 170, 180);
                    g.DrawBezier(seamShadow, 170, 180, 181, 215, 222, 238, 218, 278);
                    g.DrawBezier(seamShadow, 218, 278, 215, 310, 199, 335, 180, 351);
                }
                using (Pen seamLight = new Pen(Color.FromArgb(105, 221, 163, 99), 2.5f)) {
                    seamLight.StartCap = LineCap.Round; seamLight.EndCap = LineCap.Round;
                    g.DrawBezier(seamLight, 221, 74, 184, 116, 157, 154, 168, 180);
                    g.DrawBezier(seamLight, 168, 180, 179, 215, 220, 238, 216, 278);
                    g.DrawBezier(seamLight, 216, 278, 213, 310, 197, 335, 178, 351);
                }

                PointF[] band = { new PointF(92, 123), new PointF(311, 91), new PointF(318, 119), new PointF(99, 153) };
                using (SolidBrush red = new SolidBrush(Color.FromArgb(255, 172, 39, 47))) g.FillPolygon(red, band);
                using (Pen bandEdge = new Pen(Color.FromArgb(255, 98, 27, 34), 4f)) g.DrawLine(bandEdge, 96, 151, 316, 116);
                using (Pen bandShine = new Pen(Color.FromArgb(115, 255, 157, 126), 3f)) g.DrawLine(bandShine, 105, 128, 307, 99);
                g.ResetClip();

                using (GraphicsPath tail = new GraphicsPath()) {
                    tail.StartFigure();
                    tail.AddBezier(302, 96, 325, 79, 347, 81, 359, 96);
                    tail.AddBezier(349, 103, 342, 116, 349, 128, 358, 137);
                    tail.AddBezier(332, 131, 320, 122, 312, 116, 306, 113);
                    tail.CloseFigure();
                    using (SolidBrush red = new SolidBrush(Color.FromArgb(255, 190, 45, 51))) g.FillPath(red, tail);
                    using (Pen edge = new Pen(Color.FromArgb(255, 98, 27, 34), 4f)) g.DrawPath(edge, tail);
                }

                using (GraphicsPath left = Lens(116, 170, false))
                using (GraphicsPath right = Lens(211, 169, true)) {
                    using (SolidBrush frame = new SolidBrush(Color.FromArgb(255, 27, 25, 25))) { g.FillPath(frame, left); g.FillPath(frame, right); }
                    using (Pen edge = new Pen(Color.FromArgb(255, 12, 15, 16), 7f)) { g.DrawPath(edge, left); g.DrawPath(edge, right); }
                    using (Pen glint = new Pen(Color.FromArgb(150, 211, 233, 207), 3f)) {
                        glint.StartCap = LineCap.Round; glint.EndCap = LineCap.Round;
                        g.DrawLine(glint, 133, 180, 150, 178);
                        g.DrawLine(glint, 229, 178, 247, 177);
                    }
                }
                using (Pen bridge = new Pen(Color.FromArgb(255, 20, 20, 20), 9f)) {
                    bridge.StartCap = LineCap.Round; bridge.EndCap = LineCap.Round;
                    g.DrawLine(bridge, 194, 185, 213, 184);
                    g.DrawLine(bridge, 118, 178, 99, 172);
                    g.DrawLine(bridge, 291, 178, 309, 171);
                }

                using (Pen shine = new Pen(Color.FromArgb(115, 245, 194, 133), 5f)) {
                    shine.StartCap = LineCap.Round; shine.EndCap = LineCap.Round;
                    g.DrawBezier(shine, 113, 272, 119, 306, 141, 329, 161, 338);
                }
                using (SolidBrush glimmer = new SolidBrush(Color.FromArgb(175, 244, 200, 139)))
                    g.FillEllipse(glimmer, 112, 250, 7, 14);
            }
            bitmap.Save(filename, ImageFormat.Png);
        }
    }
}
'@

Add-Type -TypeDefinition $renderer -ReferencedAssemblies System.Drawing
$resourceRoot = Join-Path $PSScriptRoot '..\android\app\src\main\res'
$densities = @(
    @{ Name = 'mipmap-mdpi'; Icon = 48; Foreground = 108 },
    @{ Name = 'mipmap-hdpi'; Icon = 72; Foreground = 162 },
    @{ Name = 'mipmap-xhdpi'; Icon = 96; Foreground = 216 },
    @{ Name = 'mipmap-xxhdpi'; Icon = 144; Foreground = 324 },
    @{ Name = 'mipmap-xxxhdpi'; Icon = 192; Foreground = 432 }
)
foreach ($density in $densities) {
    $folder = Join-Path $resourceRoot $density.Name
    [void][System.IO.Directory]::CreateDirectory($folder)
    [BeanIconRenderer]::Render((Join-Path $folder 'ic_launcher.png'), $density.Icon, $true, $false)
    [BeanIconRenderer]::Render((Join-Path $folder 'ic_launcher_round.png'), $density.Icon, $true, $true)
    [BeanIconRenderer]::Render((Join-Path $folder 'ic_launcher_foreground.png'), $density.Foreground, $false, $false)
}
Write-Output 'Generated adaptive, standard, and round launcher PNGs at all Android density sizes.'
