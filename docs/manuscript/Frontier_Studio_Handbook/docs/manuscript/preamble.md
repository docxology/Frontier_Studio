# LaTeX preamble

Packages and settings for the rendered PDF. The docxology/template renderer reads the fenced block
below into the combined document's preamble. The handbook looks like a storybook within what the
template's LaTeX path already loads: it compiles with XeLaTeX, and the template's header loads
`unicode-math`, which loads `fontspec`, so the faces below are set with `fontspec` and nothing else
is added. The faces are TeX Gyre Pagella for the text and TeX Gyre Bonum for the display type, both
in a standard TeX Live. Headings are restyled with the kernel's own `\@startsection`, so no sectioning
package is needed. Margins are generous and the leading is loose.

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

% Layout: wide margins and loose leading give the page room to breathe.
\usepackage{geometry}
\geometry{margin=1.35in,includefoot}
\linespread{1.1}
% No single line of a paragraph is left alone at the head or foot of a page.
\widowpenalty=10000
\clubpenalty=10000
\usepackage{float}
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

% Headings in the display face and a warm colour, with room above them. No drop caps.
\makeatletter
\renewcommand\section{\@startsection{section}{1}{\z@}{-4ex \@plus -1ex \@minus -.2ex}{2.4ex \@plus .2ex}{\sffamily\Large\bfseries\color{ember}}}
\renewcommand\subsection{\@startsection{subsection}{2}{\z@}{-3ex \@plus -1ex \@minus -.2ex}{1.5ex \@plus .2ex}{\sffamily\large\bfseries\color{moss}}}
\makeatother

% Cross-references and citations. Addresses print in the text face and may break after a hyphen
% as well as a slash.
\PassOptionsToPackage{hyphens}{url}
\usepackage{hyperref}
\urlstyle{same}
\hypersetup{
    colorlinks=true,
    allcolors=ember,
    linkcolor=ember,
    citecolor=ember,
    urlcolor=ember
}
\usepackage[capitalise,noabbrev]{cleveref}
\usepackage{natbib}
```
