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
\newtheorem{theorem}{Theorem}[section]
\newtheorem{remark}[theorem]{Remark}
\newtheorem{example}[theorem]{Example}
\usepackage{listings}
\lstset{basicstyle=\ttfamily\small,breaklines=true,columns=fullflexible}

% Layout
\usepackage{geometry}
\geometry{margin=1in,includefoot}
\usepackage{float}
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
\hypersetup{
    colorlinks=true,
    allcolors=frontier
}
\usepackage[capitalise,noabbrev]{cleveref}
\usepackage{natbib}
```
