package com.habitlab.shared

/**
 * expect/actual 演示：编译期就要求每个 target 给出实现，
 * 缺一个 target 直接编译失败（对比：运行时才发现的平台分支）。
 */
expect fun platformName(): String

/** 当前平台存储目录的人类可读描述，用于排查"数据到底写哪了" */
expect fun platformStoreHint(): String
