# LaTeX preamble

Packages and settings for the rendered PDF. The docxology/template renderer reads the fenced block
below into the combined document's preamble. The handbook looks like a storybook within what the
template's LaTeX path already loads: it compiles with XeLaTeX, and the template's header loads
`unicode-math`, which loads `fontspec`, so the faces below are set with `fontspec` and nothing else
is added. The faces are TeX Gyre Pagella for the text and TeX Gyre Bonum for the display type, both
in a standard TeX Live. Headings are restyled with the kernel's own `\@startsection`, so no sectioning
package is needed. Margins are narrow and the leading is loose.

```latex
% Mathematics. The template expects the theorem environments and listings to be declared here,
% and adds and warns about any that are missing.
\usepackage{amsmath}
\usepackage{amssymb}
\usepackage{amsthm}
\newtheorem{theorem}{Theorem}[section]
\newtheorem{remark}[theorem]{Remark}
\newtheorem{example}[theorem]{Example}
\usepackage{listings}
\lstset{basicstyle=\ttfamily\small,breaklines=true,columns=fullflexible}

% Layout: narrow margins leave the page to the words and pictures; loose leading keeps it easy to read.
\usepackage{geometry}
\geometry{margin=0.8in,includefoot}
\linespread{1.1}
% No single line of a paragraph is left alone at the head or foot of a page.
\widowpenalty=10000
\clubpenalty=10000
\usepackage{float}
% A figure may share a page with text freely, so a picture does not leave a page mostly empty.
\renewcommand{\topfraction}{0.92}
\renewcommand{\bottomfraction}{0.85}
\renewcommand{\textfraction}{0.06}
\renewcommand{\floatpagefraction}{0.78}
\setcounter{topnumber}{3}
\setcounter{bottomnumber}{2}
\setcounter{totalnumber}{5}
\usepackage{graphicx}

% Tables
\usepackage{booktabs}
\usepackage{longtable}
\usepackage{array}

% Typography: a warm text face and a rounder display face, both from TeX Gyre.
\usepackage{microtype}
\usepackage{xcolor}
\definecolor{ember}{HTML}{8A3B12}
\definecolor{moss}{HTML}{3F5E3A}
\setmainfont{texgyrepagella}[Extension=.otf,UprightFont=*-regular,BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]
\setsansfont{texgyrebonum}[Extension=.otf,UprightFont=*-regular,BoldFont=*-bold,ItalicFont=*-italic,BoldItalicFont=*-bolditalic]

% Headings in the display face and a warm color, with room above them. No drop caps.
\makeatletter
\renewcommand\section{\@startsection{section}{1}{\z@}{-4ex \@plus -1ex \@minus -.2ex}{2.4ex \@plus .2ex}{\sffamily\Large\bfseries\color{ember}}}
\renewcommand\subsection{\@startsection{subsection}{2}{\z@}{-3ex \@plus -1ex \@minus -.2ex}{1.5ex \@plus .2ex}{\sffamily\large\bfseries\color{moss}}}
\makeatother

% Cross-references and citations. Addresses print in the text face and may break after a hyphen
% as well as a slash.
\PassOptionsToPackage{hyphens}{url}
\usepackage{hyperref}
\urlstyle{same}
\definecolor{linkred}{HTML}{C8102E}
\hypersetup{
    colorlinks=true,
    allcolors=linkred
}
\definecolor{covertitle}{HTML}{5A2408}
\definecolor{coversub}{HTML}{3F5E3A}

% The front of the book: a cover and three full-page plates, each a picture that fills the whole sheet
% (drawn by tools/manuscripts/art-handbook.mjs). The template's own text title page is taken in and not printed;
% the title, authors and date are set over the cover instead.
\usepackage{eso-pic}
\newcommand{\frontierplate}[1]{%
  \clearpage\thispagestyle{empty}%
  \AddToShipoutPictureBG*{\includegraphics[width=\paperwidth,height=\paperheight]{../figures/#1}}%
  \null\clearpage}
\makeatletter
\renewenvironment{titlepage}{\setbox\z@=\vbox\bgroup}{\egroup
  \clearpage\thispagestyle{empty}%
  \AddToShipoutPictureBG*{\includegraphics[width=\paperwidth,height=\paperheight]{../figures/fig_hb_cover.png}}%
  \AddToShipoutPictureFG*{%
    \AtPageUpperLeft{\raisebox{-0.30\paperheight}{\makebox[\paperwidth][c]{\parbox{0.70\paperwidth}{\centering
      {\sffamily\fontsize{34}{40}\selectfont\bfseries\color{covertitle} The Frontier Handbook\par}\vspace{0.9em}
      {\sffamily\fontsize{14}{19}\selectfont\color{coversub} A Storybook for Playing the Reveal\par}}}}}%
    \AtPageLowerLeft{\raisebox{0.030\paperheight}{\makebox[\paperwidth][c]{\parbox{0.86\paperwidth}{\centering\color{white}
      {\normalsize\bfseries Daniel Ari Friedman\textsuperscript{1,2}\quad\textperiodcentered\quad Pru Mendez\textsuperscript{1}\par}\vspace{0.25em}
      {\footnotesize \textsuperscript{1}FractiAI\quad \textsuperscript{2}Active Inference Institute\quad\textperiodcentered\quad \@date\par}\vspace{0.2em}
      {\footnotesize\ttfamily doi:10.5281/zenodo.24690127\par}}}}}}%
  \null\clearpage
  \frontierplate{fig_hb_plate1.png}\frontierplate{fig_hb_plate2.png}\frontierplate{fig_hb_plate3.png}}
\makeatother

\usepackage[capitalise,noabbrev]{cleveref}
\usepackage{natbib}
```
