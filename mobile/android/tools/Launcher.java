import java.awt.*;
import java.awt.geom.Ellipse2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.file.*;
import javax.imageio.ImageIO;

// Build tool only. The shipped iOS artwork is the single source for both shells.
final class Launcher {
    static BufferedImage image(int size) {
        return new BufferedImage(size, size, BufferedImage.TYPE_INT_ARGB);
    }

    static BufferedImage scale(BufferedImage src, int size) {
        BufferedImage out = image(size);
        Graphics2D g = out.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
        g.drawImage(src, 0, 0, size, size, null);
        g.dispose();
        return out;
    }

    static void save(BufferedImage img, Path file) throws IOException {
        Files.createDirectories(file.getParent());
        ImageIO.write(img, "png", file.toFile());
    }

    public static void main(String[] args) throws IOException {
        BufferedImage art = ImageIO.read(Path.of(args[0]).toFile());
        if (art.getWidth() != 1024 || art.getHeight() != 1024) throw new IOException("Unexpected NT9 artwork");
        Path res = Path.of(args[1]);
        BufferedImage tile = scale(art, 192);
        save(tile, res.resolve("mipmap-xxxhdpi/ic_launcher.png"));
        BufferedImage round = image(192);
        Graphics2D g = round.createGraphics();
        g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g.setColor(Color.WHITE);
        g.fill(new Ellipse2D.Double(0, 0, 192, 192));
        g.setComposite(AlphaComposite.SrcIn);
        g.drawImage(tile, 0, 0, null);
        g.dispose();
        save(round, res.resolve("mipmap-xxxhdpi/ic_launcher_round.png"));

        // Android masks 72 of 108 dp. Preserve the original nine keys inside
        // that viewport and extend only the dark gradient under the mask.
        BufferedImage fg = image(1536), bg = image(1536), mono = image(1536);
        for (int y=0;y<1536;y++) {
            int row = Math.max(0, Math.min(1023, y-256));
            int left = art.getRGB(0, row), right = art.getRGB(1023, row);
            for (int x=0;x<1536;x++) {
                int col = Math.max(0, Math.min(1023, x-256));
                int color = art.getRGB(col, row);
                // Green ranges from 30–77 in the gradient to 192–249 in the keys.
                if ((color >> 8 & 255) > 126) {
                    fg.setRGB(x,y,color);
                    mono.setRGB(x,y,0xffffffff);
                    bg.setRGB(x,y,col<512 ? left : right);
                } else bg.setRGB(x,y,color);
            }
        }
        Path draw = res.resolve("drawable-xxxhdpi");
        save(scale(fg,432), draw.resolve("nt9_keys.png"));
        save(scale(bg,432), draw.resolve("nt9_surface.png"));
        save(scale(mono,432), draw.resolve("nt9_mono.png"));
    }
}
