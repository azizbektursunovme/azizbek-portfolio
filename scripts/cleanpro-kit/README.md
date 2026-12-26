# CleanPro brand kit

Everything in `public/work/cleanpro` except the original logo file comes from here.

    npm i @fontsource-variable/syne @fontsource-variable/montserrat && mkdir -p out tex site
    python3 logo.py                                  # logo versions, out/*.svg
    node shot.cjs tex.html tex front back label label2
    python3 mock.py cards r-cards.png 110            # needs Blender's bpy
    python3 mock.py bottles r-bottles.png 110
    python3 guide.py && node pdf.cjs                 # guide.pdf, 15 pages
    python3 board.py && node shot.cjs board.html site board vanp polos posts

The cards show no real telephone number.
