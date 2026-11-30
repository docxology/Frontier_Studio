# LaTeX preamble

Packages and settings for the rendered PDF. The docxology/template renderer reads the fenced block
below into the combined document's preamble. It loads only packages the template already loads
(amsmath, amsthm, listings, geometry, float, graphicx, booktabs, longtable, array, microtype,
xcolor, hyperref, cleveref, natbib).

```latex
% Mathematics. The template expects the theorem environments and listings to be declared here,
% and adds and warns about any that are missing.
\usepackage{amsmath}
\usepackage{amssymb}
\usepackage{amsthm}
\theoremstyle{plain}
\newtheorem{theorem}{Theorem}[section]
\newtheorem{proposition}[theorem]{Proposition}
\newtheorem{lemma}[theorem]{Lemma}
\newtheorem{corollary}[theorem]{Corollary}
\theoremstyle{definition}
\newtheorem{definition}[theorem]{Definition}
\newtheorem{invariant}[theorem]{Invariant}
\newtheorem{property}[theorem]{Property}
\newtheorem{procedure}[theorem]{Algorithm}
\newtheorem{example}[theorem]{Example}
\theoremstyle{remark}
\newtheorem{remark}[theorem]{Remark}
% One counter, numbered within each section, shared by every statement above. A reference names its kind in its own
% macro because cleveref cannot tell kinds apart when they share a counter declared before it is loaded.
\newcommand{\defref}[1]{Definition~\ref{#1}}
\newcommand{\invref}[1]{Invariant~\ref{#1}}
\newcommand{\propref}[1]{Proposition~\ref{#1}}
\newcommand{\propertyref}[1]{Property~\ref{#1}}
\newcommand{\lemref}[1]{Lemma~\ref{#1}}
\newcommand{\corref}[1]{Corollary~\ref{#1}}
\newcommand{\algref}[1]{Algorithm~\ref{#1}}
\usepackage{listings}
\lstset{basicstyle=\ttfamily\small,breaklines=true,columns=fullflexible}

% Layout
\usepackage{geometry}
\geometry{margin=0.62in,includefoot}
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

% Typography. Lone first or last lines of a paragraph at a page edge are discouraged (not forbidden: a page of
% short paragraphs, headings and a figure must still be able to break), and lines with long code names get slack.
\widowpenalty=3000
\clubpenalty=3000
\raggedbottom
\setlength{\emergencystretch}{3em}
\usepackage{microtype}
\usepackage{xcolor}
\definecolor{frontier}{HTML}{1F4E79}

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
\definecolor{covertitle}{HTML}{14171C}
\definecolor{coversub}{HTML}{3A3F48}

% The front of the book: a cover and three full-page plates, each a picture that fills the whole sheet
% (drawn by tools/manuscripts/art-architecture.mjs). The template's own text title page is taken in and not printed;
% the title, authors and date are set over the cover instead.
\usepackage{eso-pic}
\newcommand{\frontierplate}[1]{%
  \clearpage\thispagestyle{empty}%
  \AddToShipoutPictureBG*{\includegraphics[width=\paperwidth,height=\paperheight]{../figures/#1}}%
  \null\clearpage}
\makeatletter
\renewenvironment{titlepage}{\setbox\z@=\vbox\bgroup}{\egroup
  \clearpage\thispagestyle{empty}%
  \AddToShipoutPictureBG*{\includegraphics[width=\paperwidth,height=\paperheight]{../figures/fig_ar_cover.png}}%
  \AddToShipoutPictureFG*{%
    \AtPageUpperLeft{\raisebox{-0.30\paperheight}{\makebox[\paperwidth][c]{\parbox{0.70\paperwidth}{\centering
      {\sffamily\fontsize{34}{40}\selectfont\bfseries\color{covertitle} Frontier Studio\par}\vspace{0.9em}
      {\sffamily\fontsize{14}{19}\selectfont\color{coversub} One Simulation, Three Views, and a Reveal That Rewards Exploration\par}}}}}%
    \AtPageLowerLeft{\raisebox{0.030\paperheight}{\makebox[\paperwidth][c]{\parbox{0.86\paperwidth}{\centering\color{white}
      {\normalsize\bfseries Daniel Ari Friedman\textsuperscript{1,2}\quad\textperiodcentered\quad Pru Mendez\textsuperscript{1}\par}\vspace{0.25em}
      {\footnotesize \textsuperscript{1}FractiAI\quad \textsuperscript{2}Active Inference Institute\quad\textperiodcentered\quad \@date\par}\vspace{0.2em}
      {\footnotesize\ttfamily doi:10.5281/zenodo.24690125\par}}}}}}%
  \null\clearpage
  \frontierplate{fig_ar_plate1.png}\frontierplate{fig_ar_plate2.png}\frontierplate{fig_ar_plate3.png}}
\makeatother

\usepackage[capitalise,noabbrev]{cleveref}
\usepackage{natbib}
```
