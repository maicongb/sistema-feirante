package br.org.associacaofeirantes.auth.repository;

import br.org.associacaofeirantes.auth.domain.Perfil;
import br.org.associacaofeirantes.auth.domain.Usuario;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UsuarioRepository extends JpaRepository<Usuario, Long> {

    boolean existsByLogin(String login);

    boolean existsByPerfil(Perfil perfil);

    /** Trava a linha para o contador de falhas não ser burlado por requisições simultâneas. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.login = :login and u.perfil = :perfil")
    Optional<Usuario> buscarParaAtualizar(@Param("login") String login, @Param("perfil") Perfil perfil);

    List<Usuario> findByPerfil(Perfil perfil);

    /**
     * F2-S1: trava as contas ativas da Diretoria, sempre na mesma ordem, antes de contar quantas sobram.
     * Duas desativações simultâneas esperam uma pela outra e a segunda já vê o resultado da primeira.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.perfil = br.org.associacaofeirantes.auth.domain.Perfil.DIRETORIA"
            + " and u.ativo = true order by u.id")
    List<Usuario> travarDiretoriaAtiva();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from Usuario u where u.id = :id")
    Optional<Usuario> buscarParaAtualizarPorId(@Param("id") Long id);
}
