# 本机覆盖率文件的模板。复制成 local.ps1（已被 git 忽略）后按这台电脑的实际情况填写。
#
# env.ps1 在调用 mise 之前引入 local.ps1，所以这里设置的值会覆盖从 Windows 用户环境读到的值。
# 只写变量名和占位符；真实路径不要提交进仓库。
#
# 需要的变量：
#   MISE_DATA_DIR    mise 安装工具的位置，例如 "D:\mise\data"
#   MISE_CACHE_DIR   mise 的下载缓存，例如 "D:\mise\cache"
#   MISE_STATE_DIR   mise 的状态目录，例如 "D:\mise\state"
#   HOME             .mise.toml 用 {{ env.HOME }} 拼 ANDROID_HOME；Windows 上默认没有这个变量，
#                    必须是 mise 数据目录可以挂接的路径，例如 "D:\mise\home"
#   GRADLE_USER_HOME Gradle 缓存和 daemon 的位置，例如 "D:\gradle"
#
# 例子（全部是占位符，不要照抄）：
#
#   $env:MISE_DATA_DIR = "D:\mise\data"
#   $env:MISE_CACHE_DIR = "D:\mise\cache"
#   $env:MISE_STATE_DIR = "D:\mise\state"
#   $env:HOME = "D:\mise\home"
#   $env:GRADLE_USER_HOME = "D:\gradle"
